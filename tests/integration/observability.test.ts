import { beforeEach, describe, expect, it, vi } from "vitest";

const sendPushToUsers = vi.hoisted(() => vi.fn(async () => 0));
vi.mock("@/lib/push", () => ({ sendPushToUsers }));

const { prisma } = await import("@/lib/prisma");
const { GET: healthRoute } = await import("@/app/api/health/route");
const { GET: cronRoute } = await import("@/app/api/cron/reminders/route");
const {
  REMINDER_JOB,
  REMINDER_STALE_AFTER_HOURS,
  METRIC_RETENTION_DAYS,
  getHealth,
  pruneMetrics,
} = await import("@/lib/observability");
const { getHomeReminderStatus, getSystemStats } = await import("@/lib/system-stats");
const { recordServiceFailure, REALTIME_SERVICE } = await import("@/lib/service-failures");
const { createHomeWithMembers, createTask } = await import("../helpers/factories");

const CRON_SECRET = process.env.CRON_SECRET!;

const request = (path: string, token?: string) =>
  new Request(`http://localhost${path}`, {
    headers: token === undefined ? {} : { authorization: `Bearer ${token}` },
  });

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 60 * 60 * 1000);

async function recordRun(options: {
  finishedAt?: Date | null;
  ok?: boolean;
  error?: string | null;
  startedAt?: Date;
}) {
  return prisma.cronRun.create({
    data: {
      job: REMINDER_JOB,
      startedAt: options.startedAt ?? options.finishedAt ?? new Date(),
      finishedAt: options.finishedAt === undefined ? new Date() : options.finishedAt,
      ok: options.ok ?? true,
      error: options.error ?? null,
    },
  });
}

beforeEach(() => {
  sendPushToUsers.mockClear();
  sendPushToUsers.mockResolvedValue(0);
});

describe("the health endpoint", () => {
  it("tells an anonymous monitor only the verdict", async () => {
    const response = await healthRoute(request("/api/health"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(Object.keys(body).sort()).toEqual(["at", "status"]);
    expect(body.status).toBe("ok");
  });

  it("never caches, so a monitor sees the current state", async () => {
    const response = await healthRoute(request("/api/health"));
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("returns the detail when the cron secret is presented", async () => {
    await recordRun({ ok: true });

    const response = await healthRoute(request("/api/health", CRON_SECRET));
    const body = await response.json();

    expect(body.database.reachable).toBe(true);
    expect(body.reminders.ok).toBe(true);
    expect(body.reminders.stale).toBe(false);
  });

  it("keeps the detail from a wrong secret", async () => {
    const body = await (await healthRoute(request("/api/health", "wrong"))).json();
    expect(body.database).toBeUndefined();
  });

  it("reports degraded, but still 200, when reminders have stopped", async () => {
    await recordRun({ finishedAt: hoursAgo(REMINDER_STALE_AFTER_HOURS + 2) });

    const response = await healthRoute(request("/api/health", CRON_SECRET));
    const body = await response.json();

    // Still reachable, so a monitor should not page anyone — but it is not healthy.
    expect(response.status).toBe(200);
    expect(body.status).toBe("degraded");
    expect(body.reminders.stale).toBe(true);
  });

  it("reports a malformed Realtime setting as degraded, naming the setting and not its value", async () => {
    vi.stubEnv("SUPABASE_URL", "SUPABASE_URL=https://ref.supabase.co");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_x");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_x");
    vi.stubEnv("SUPABASE_JWT_SECRET", "a-jwt-secret");
    vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const anonymous = await (await healthRoute(request("/api/health"))).json();
      expect(Object.keys(anonymous).sort()).toEqual(["at", "status"]);
      expect(anonymous.status).toBe("degraded");

      const body = await (await healthRoute(request("/api/health", CRON_SECRET))).json();
      expect(body.realtime).toMatchObject({ state: "broken", problem: "SUPABASE_URL is not a URL" });
      expect(JSON.stringify(body)).not.toContain("ref.supabase.co");
    } finally {
      vi.unstubAllEnvs();
      vi.restoreAllMocks();
    }
  });

  it("is plainly off, and healthy, with no Realtime settings at all", async () => {
    const body = await (await healthRoute(request("/api/health", CRON_SECRET))).json();
    expect(body.status).toBe("ok");
    expect(body.realtime).toEqual({ state: "off", problem: null, lastFailure: null });
  });

  it("carries the latest failed broadcast in the detail", async () => {
    await recordServiceFailure(REALTIME_SERVICE, "first");
    await recordServiceFailure(REALTIME_SERVICE, "Failed to parse URL from https://x");

    const body = await (await healthRoute(request("/api/health", CRON_SECRET))).json();

    expect(body.realtime.lastFailure).toMatchObject({ detail: "Failed to parse URL from https://x" });
    expect(await prisma.serviceFailure.count()).toBe(1);
  });

  it("reports degraded when the last run failed", async () => {
    await recordRun({ ok: false, error: "boom" });

    const body = await (await healthRoute(request("/api/health", CRON_SECRET))).json();

    expect(body.status).toBe("degraded");
    expect(body.reminders.error).toBe("boom");
  });

  it("treats a never-run job as healthy, not broken", async () => {
    const health = await getHealth();

    expect(health.reminders.lastRunAt).toBeNull();
    expect(health.reminders.stale).toBe(false);
    expect(health.status).toBe("ok");
  });

  it("ignores a run that never finished when judging freshness", async () => {
    await recordRun({ finishedAt: null });

    const health = await getHealth();

    expect(health.reminders.lastRunAt).toBeNull();
  });
});

describe("the reminder job's heartbeat", () => {
  it("records a successful run with its counts", async () => {
    const { home, member } = await createHomeWithMembers();
    await createTask({ homeId: home.id, createdById: member.id, nextDueAt: hoursAgo(48) });
    sendPushToUsers.mockResolvedValue(2);

    await cronRoute(request("/api/cron/reminders", CRON_SECRET));

    const run = await prisma.cronRun.findFirstOrThrow();
    expect(run).toMatchObject({
      job: REMINDER_JOB,
      ok: true,
      tasksDue: 1,
      notificationsSent: 2,
      error: null,
    });
    expect(run.finishedAt).toBeInstanceOf(Date);
  });

  it("records a run even when nothing was due", async () => {
    await cronRoute(request("/api/cron/reminders", CRON_SECRET));

    expect(await prisma.cronRun.findFirstOrThrow()).toMatchObject({ ok: true, tasksDue: 0 });
  });

  it("records the failure and answers 500 when the run throws", async () => {
    const { home, member } = await createHomeWithMembers();
    await createTask({ homeId: home.id, createdById: member.id, nextDueAt: hoursAgo(48) });
    sendPushToUsers.mockRejectedValue(new Error("push gateway unreachable"));

    const response = await cronRoute(request("/api/cron/reminders", CRON_SECRET));

    expect(response.status).toBe(500);
    const run = await prisma.cronRun.findFirstOrThrow();
    expect(run).toMatchObject({ ok: false, error: "push gateway unreachable" });
    expect(run.finishedAt).toBeInstanceOf(Date);
  });

  it("leaves no heartbeat for an unauthorised request", async () => {
    await cronRoute(request("/api/cron/reminders", "wrong"));

    expect(await prisma.cronRun.count()).toBe(0);
  });

  it("makes a stalled schedule visible through health", async () => {
    await recordRun({ finishedAt: hoursAgo(48) });

    const health = await getHealth();

    expect(health.status).toBe("degraded");
    expect(health.reminders.ageHours).toBeGreaterThan(REMINDER_STALE_AFTER_HOURS);
  });
});

describe("slow query logging", () => {
  // Lowered only here. Everywhere else the threshold is parked out of reach, so an
  // ordinary slow test query cannot leave rows behind and upset another test.
  const THRESHOLD_MS = 300;
  const parked = process.env.SLOW_QUERY_MS;

  beforeEach(() => {
    process.env.SLOW_QUERY_MS = String(THRESHOLD_MS);
    return () => {
      process.env.SLOW_QUERY_MS = parked;
    };
  });

  /** pg_sleep returns void, which Prisma cannot deserialize — hence the cast. */
  const sleep = (ms: number) =>
    prisma.$queryRawUnsafe(`SELECT pg_sleep(${ms / 1000})::text AS slept`);

  it("records a call that crosses the threshold", async () => {
    await sleep(THRESHOLD_MS + 250);

    // The write is deliberately not awaited by the extension, so give it a moment.
    await expect
      .poll(async () => prisma.slowQuery.count(), { timeout: 5000 })
      .toBeGreaterThan(0);

    const recorded = await prisma.slowQuery.findFirstOrThrow();
    expect(recorded.durationMs).toBeGreaterThanOrEqual(THRESHOLD_MS);
  });

  it("leaves a call under the threshold unrecorded", async () => {
    // Raised beyond anything a query could take, rather than trusting a real call to
    // be quick: on a loaded machine even a count() can cross a few hundred
    // milliseconds, which would make this fail for no good reason.
    process.env.SLOW_QUERY_MS = "60000";

    await sleep(400);
    await new Promise((resolve) => setTimeout(resolve, 250));

    expect(await prisma.slowQuery.count()).toBe(0);
  });

  it("does not log its own writes, which would never terminate", async () => {
    await sleep(THRESHOLD_MS + 250);
    await expect.poll(async () => prisma.slowQuery.count(), { timeout: 5000 }).toBeGreaterThan(0);

    // The guard is about which rows exist, not how many: counting twice and comparing
    // would itself be a query that could cross the threshold and change the answer.
    expect(await prisma.slowQuery.count({ where: { model: "SlowQuery" } })).toBe(0);
  });
});

describe("pruning", () => {
  it("clears metrics past the retention window and keeps the rest", async () => {
    const old = new Date(Date.now() - (METRIC_RETENTION_DAYS + 1) * 24 * 60 * 60 * 1000);

    await recordRun({ startedAt: old, finishedAt: old });
    await recordRun({ ok: true });
    await prisma.slowQuery.createMany({
      data: [
        { operation: "findMany", model: "List", durationMs: 900, createdAt: old },
        { operation: "findMany", model: "List", durationMs: 900 },
      ],
    });

    const removed = await pruneMetrics();

    expect(removed).toEqual({ slowQueries: 1, cronRuns: 1 });
    expect(await prisma.cronRun.count()).toBe(1);
    expect(await prisma.slowQuery.count()).toBe(1);
  });

  it("runs as part of the reminder job", async () => {
    const old = new Date(Date.now() - (METRIC_RETENTION_DAYS + 1) * 24 * 60 * 60 * 1000);
    await prisma.slowQuery.create({
      data: { operation: "findMany", model: "List", durationMs: 900, createdAt: old },
    });

    await cronRoute(request("/api/cron/reminders", CRON_SECRET));

    expect(await prisma.slowQuery.count()).toBe(0);
  });
});

/*
 * Both counts read "how much is this household behind on", so a one-off already done
 * must not be in them: its due date stays where it was, in the past, for ever.
 */
describe("what counts as overdue", () => {
  const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  it("counts a one-off that is past its date and not done", async () => {
    const { home, member } = await createHomeWithMembers();
    await createTask({
      homeId: home.id,
      createdById: member.id,
      intervalDays: null,
      nextDueAt: daysAgo(2),
    });

    expect((await getHomeReminderStatus(home.id)).overdue).toBe(1);
    expect((await getSystemStats()).totals.overdue).toBe(1);
  });

  it("does not count a one-off that has been done", async () => {
    const { home, member } = await createHomeWithMembers();
    await createTask({
      homeId: home.id,
      createdById: member.id,
      intervalDays: null,
      nextDueAt: daysAgo(30),
      lastCompletedAt: daysAgo(29),
    });

    expect((await getHomeReminderStatus(home.id)).overdue).toBe(0);
    expect((await getSystemStats()).totals.overdue).toBe(0);
    // It is still one of the household's tasks, and the content totals say so.
    expect((await getSystemStats()).totals.tasks).toBe(1);
  });

  it("counts the people who are told, not the phones they are told on", async () => {
    const { home, member } = await createHomeWithMembers();
    for (const n of [1, 2, 3])
      await prisma.pushSubscription.create({
        data: { userId: member.id, endpoint: `https://push.example/${n}`, p256dh: "k", auth: "a" },
      });

    const status = await getHomeReminderStatus(home.id);
    expect(status.subscriptions).toBe(1);
    expect(status.subscriptions).toBeLessThanOrEqual(status.memberCount);
  });

  it("keeps a finished one-off out of what is coming next", async () => {
    const { home, member } = await createHomeWithMembers();
    await createTask({
      homeId: home.id,
      createdById: member.id,
      title: "Done and dusted",
      intervalDays: null,
      nextDueAt: daysAgo(30),
      lastCompletedAt: daysAgo(29),
    });
    await createTask({
      homeId: home.id,
      createdById: member.id,
      title: "Still to do",
      nextDueAt: daysAgo(1),
    });

    expect((await getHomeReminderStatus(home.id)).nextDue?.title).toBe("Still to do");
  });
});
