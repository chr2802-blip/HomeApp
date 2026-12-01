import { beforeEach, describe, expect, it, vi } from "vitest";
import { isKnownPushService } from "@/lib/push-endpoint";

/** The rows `sendPushToUsers` finds, and what it does with them, with the far end played. */
const rows = vi.hoisted(() => ({ subscriptions: [] as { id: string; endpoint: string; p256dh: string; auth: string }[] }));
const deleted = vi.hoisted(() => [] as string[]);
const sendNotification = vi.hoisted(() => vi.fn(async () => ({ statusCode: 201 })));

vi.mock("web-push", () => ({ sendNotification, setVapidDetails: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    pushSubscription: {
      findMany: async () => rows.subscriptions,
      delete: async ({ where }: { where: { id: string } }) => {
        deleted.push(where.id);
      },
    },
  },
}));

const { sendPushToUsers } = await import("@/lib/push");

describe("isKnownPushService", () => {
  it("accepts the browsers' own push services", () => {
    for (const endpoint of [
      "https://fcm.googleapis.com/fcm/send/abc",
      "https://web.push.apple.com/QGt",
      "https://api.push.apple.com/3/device/abc",
      "https://updates.push.services.mozilla.com/wpush/v2/abc",
      "https://wns2-par02p.notify.windows.com/w/?token=abc",
      "https://FCM.googleapis.com/fcm/send/abc",
    ]) {
      expect(isKnownPushService(endpoint), endpoint).toBe(true);
    }
  });

  it("refuses anything else, however close it looks", () => {
    for (const endpoint of [
      "http://fcm.googleapis.com/fcm/send/abc",
      "https://fcm.googleapis.com:444/fcm/send/abc",
      "https://user:pw@fcm.googleapis.com/fcm/send/abc",
      "https://fcm.googleapis.com.evil.test/abc",
      "https://evilfcm.googleapis.com/abc",
      "https://push.apple.com.evil.test/abc",
      "https://notpush.apple.com/abc",
      "https://notify.windows.com.evil.test/abc",
      "https://example.com/push",
      "https://169.254.169.254/",
      "not a url",
      "",
    ]) {
      expect(isKnownPushService(endpoint), endpoint).toBe(false);
    }
  });
});

describe("sendPushToUsers", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "public");
    vi.stubEnv("VAPID_PRIVATE_KEY", "private");
    deleted.length = 0;
    sendNotification.mockClear();
  });

  it("never posts to a host that is not a push service, and deletes the row", async () => {
    rows.subscriptions = [
      { id: "good", endpoint: "https://fcm.googleapis.com/fcm/send/a", p256dh: "k", auth: "a" },
      { id: "bad", endpoint: "https://example.com/hook", p256dh: "k", auth: "a" },
    ];

    expect(await sendPushToUsers(["u"], { title: "t", body: "b" })).toBe(1);

    expect(sendNotification).toHaveBeenCalledTimes(1);
    expect((sendNotification.mock.calls[0] as unknown[])[0]).toMatchObject({
      endpoint: "https://fcm.googleapis.com/fcm/send/a",
    });
    expect(deleted).toEqual(["bad"]);
  });
});
