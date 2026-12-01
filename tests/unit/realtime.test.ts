import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

// A failed broadcast is kept for Admin → System; here that is a record of the call.
const recordServiceFailure = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/lib/service-failures", () => ({
  REALTIME_SERVICE: "realtime",
  recordServiceFailure,
  latestServiceFailure: vi.fn(async () => null),
}));

import {
  BROADCAST_TIMEOUT_MS,
  TOKEN_TTL_SECONDS,
  broadcastBabyChanged,
  broadcastListsChanged,
  realtimeConfig,
  realtimeSetup,
  realtimeToken,
  type RealtimeConfig,
} from "@/lib/realtime";
import { BABY_CHANGED, homeTopic, LIST_CHANGED } from "@/lib/realtime-topic";

const config: RealtimeConfig = {
  url: "https://ref.supabase.co",
  publishableKey: "sb_publishable_x",
  secretKey: "sb_secret_x",
  jwtSecret: "a-jwt-secret",
};

const env = {
  SUPABASE_URL: "https://ref.supabase.co/",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  SUPABASE_JWT_SECRET: "a-jwt-secret",
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("realtimeConfig", () => {
  it("is all four settings, with the URL's trailing slash dropped", () => {
    expect(realtimeConfig(env)).toEqual(config);
  });

  // Half a configuration is none: a token nobody can verify, or a socket nobody tells.
  it.each(Object.keys(env))("is off without %s, and says which is missing", (missing) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(realtimeConfig({ ...env, [missing]: " " })).toBeNull();
    expect(realtimeSetup({ ...env, [missing]: " " })).toEqual({ state: "broken", problem: `${missing} not set` });
  });

  it("is plainly off with none of them", () => {
    expect(realtimeSetup({})).toEqual({ state: "off" });
  });

  // Production's value for six weeks: the setting's name pasted into its value.
  it.each([
    ["SUPABASE_URL=https://ref.supabase.co", "SUPABASE_URL is not a URL"],
    ["ref.supabase.co", "SUPABASE_URL is not a URL"],
    ["ftp://ref.supabase.co", "SUPABASE_URL is not an http(s) address"],
    ["https://user:pw@ref.supabase.co", "SUPABASE_URL carries more than an address"],
  ])("is broken, not on, when SUPABASE_URL is %s", (url, problem) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(realtimeSetup({ ...env, SUPABASE_URL: url })).toEqual({ state: "broken", problem });
    expect(realtimeConfig({ ...env, SUPABASE_URL: url })).toBeNull();
    // Logged by name, never with the value.
    for (const [line] of log.mock.calls) expect(String(line)).not.toContain("ref.supabase.co");
  });

  it("logs a broken setup once, not on every write", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = { ...env, SUPABASE_URL: "nonsense-once" };
    for (let i = 0; i < 3; i++) realtimeConfig({ ...broken, SUPABASE_JWT_SECRET: "" });
    expect(log.mock.calls.filter(([line]) => String(line).includes("realtime_misconfigured"))).toHaveLength(1);
  });
});

describe("realtimeToken", () => {
  const now = new Date("2026-09-26T10:00:00Z");
  const { token, expiresAt } = realtimeToken(config, "user-1", ["h1", "h2"], now);
  const [header, payload, signature] = token.split(".");

  it("is an HS256 JWT signed with the project's JWT secret", () => {
    expect(JSON.parse(Buffer.from(header, "base64url").toString())).toEqual({ alg: "HS256", typ: "JWT" });
    const expected = createHmac("sha256", config.jwtSecret).update(`${header}.${payload}`).digest("base64url");
    expect(signature).toBe(expected);
  });

  it("carries the claims Realtime and the policy read, and expires soon", () => {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
    const issuedAt = now.getTime() / 1000;
    expect(claims).toEqual({
      sub: "user-1",
      role: "authenticated",
      aud: "authenticated",
      iat: issuedAt,
      exp: issuedAt + TOKEN_TTL_SECONDS,
      homes: ["h1", "h2"],
    });
    expect(expiresAt).toBe(claims.exp);
    expect(TOKEN_TTL_SECONDS).toBeLessThanOrEqual(60 * 60);
  });
});

describe("broadcastListsChanged", () => {
  it("sends one private nudge per list, naming nothing but the list", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);

    await broadcastListsChanged(config, "h1", ["l1", "l2"]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://ref.supabase.co/realtime/v1/api/broadcast");
    expect(init.headers).toMatchObject({ apikey: config.secretKey });
    expect(JSON.parse(String(init.body))).toEqual({
      messages: [
        { topic: "home:h1", event: LIST_CHANGED, payload: { listId: "l1" }, private: true },
        { topic: "home:h1", event: LIST_CHANGED, payload: { listId: "l2" }, private: true },
      ],
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(BROADCAST_TIMEOUT_MS).toBeLessThan(10_000);
  });

  it("sends nothing for no lists", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await broadcastListsChanged(config, "h1", []);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  // The write has already happened; a phone that misses the nudge finds out at its poll.
  it("never throws, whether Realtime refuses or cannot be reached", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 500 })));
    await expect(broadcastListsChanged(config, "h1", ["l1"])).resolves.toBeUndefined();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    await expect(broadcastListsChanged(config, "h1", ["l1"])).resolves.toBeUndefined();
  });

  it("keeps the latest failure where Admin → System reads it, and nothing when it worked", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    recordServiceFailure.mockClear();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 202 })));
    await broadcastListsChanged(config, "h1", ["l1"]);
    expect(recordServiceFailure).not.toHaveBeenCalled();

    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 401 })));
    await broadcastListsChanged(config, "h1", ["l1"]);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to parse URL"); }));
    await broadcastListsChanged(config, "h1", ["l1"]);

    expect(recordServiceFailure.mock.calls).toEqual([
      ["realtime", "Realtime answered 401"],
      ["realtime", "Failed to parse URL"],
    ]);
  });
});

describe("broadcastBabyChanged", () => {
  // The baby log is drawn from the whole of it, so the nudge names nothing at all.
  it("sends one private nudge on the home's channel, carrying nothing", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);

    await broadcastBabyChanged(config, "h1");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      messages: [{ topic: "home:h1", event: BABY_CHANGED, payload: {}, private: true }],
    });
  });

  it("never throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    await expect(broadcastBabyChanged(config, "h1")).resolves.toBeUndefined();
  });
});

describe("the topic and the policy that guards it", () => {
  // The migration reads the home id back out of the topic by position, so the two have to
  // agree on the prefix — a renamed topic would lock every phone out, silently.
  const sql = readFileSync(
    "prisma/migrations/20260930120000_realtime_home_channels/migration.sql",
    "utf8",
  );
  const prefix = homeTopic("");

  it("matches the prefix the policy checks", () => {
    expect(sql).toContain(`LIKE '${prefix}%'`);
    expect(sql).toContain(`substr((SELECT realtime.topic()), ${prefix.length + 1})`);
  });

  it("reads the same claim the token carries", () => {
    expect(sql).toContain("-> 'homes'");
  });

  it("lets phones listen and never send", () => {
    expect(sql).toContain("FOR SELECT TO authenticated");
    expect(sql).not.toMatch(/FOR (INSERT|ALL)/);
  });
});
