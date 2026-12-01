import { describe, expect, it, vi } from "vitest";

const sendPushToUsers = vi.hoisted(() => vi.fn(async () => 1));
vi.mock("@/lib/push", () => ({ sendPushToUsers }));
// A push service is a public host; `.test` names resolve nowhere, so every name here
// resolves to one public address unless a test says otherwise.
const lookup = vi.hoisted(() => vi.fn(async () => [{ address: "142.250.74.10", family: 4 }]));
vi.mock("node:dns/promises", () => ({ lookup }));

const { prisma } = await import("@/lib/prisma");
const { removeSubscription, saveSubscription, sendTestPush } = await import("@/app/actions/push");
const { createHomeWithMembers, createUser, signIn } = await import("../helpers/factories");
const { expectRedirectToLogin } = await import("../helpers/expect");
const { attemptsAllowed } = await import("@/lib/rate-limit");

// The shapes a browser hands out: a base64url P-256 point and a 16-byte secret.
const keys = {
  p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM",
  auth: "tBHItJI5svbpez7KI4CCXg",
};

const ROTATED = {
  p256dh: "BOtatedALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM",
  auth: "rotatedJI5svbpez7KI4CCX",
};

function subscribe(userId: string, endpoint: string) {
  return prisma.pushSubscription.create({
    data: { userId, endpoint, p256dh: keys.p256dh, auth: keys.auth },
  });
}

describe("registering a device", () => {
  it("saves the subscription against the signed-in person", async () => {
    const { member } = await createHomeWithMembers();
    await signIn(member);

    await saveSubscription({ endpoint: "https://fcm.googleapis.com/fcm/send/a", keys });

    expect(await prisma.pushSubscription.findFirstOrThrow()).toMatchObject({
      userId: member.id,
      endpoint: "https://fcm.googleapis.com/fcm/send/a",
    });
  });

  it("updates the keys when the same device re-registers", async () => {
    const { member } = await createHomeWithMembers();
    await subscribe(member.id, "https://fcm.googleapis.com/fcm/send/a");
    await signIn(member);

    await saveSubscription({
      endpoint: "https://fcm.googleapis.com/fcm/send/a",
      keys: { p256dh: ROTATED.p256dh, auth: ROTATED.auth },
    });

    expect(await prisma.pushSubscription.count()).toBe(1);
    expect((await prisma.pushSubscription.findFirstOrThrow()).p256dh).toBe(ROTATED.p256dh);
  });

  it("moves a shared device to whoever is signed in on it", async () => {
    // A family tablet: the endpoint belongs to the device, so it follows the user.
    const { member, admin } = await createHomeWithMembers();
    await subscribe(member.id, "https://fcm.googleapis.com/fcm/send/tablet");
    await signIn(admin);

    await saveSubscription({ endpoint: "https://fcm.googleapis.com/fcm/send/tablet", keys });

    expect(await prisma.pushSubscription.count()).toBe(1);
    expect((await prisma.pushSubscription.findFirstOrThrow()).userId).toBe(admin.id);
  });

  it("refuses an endpoint that is not a push service on the public internet", async () => {
    const { member } = await createHomeWithMembers();
    await signIn(member);
    lookup.mockResolvedValueOnce([{ address: "10.0.0.7", family: 4 }]);

    for (const endpoint of [
      // A browser's push service whose name resolves inside: the first to reach DNS.
      "https://fcm.googleapis.com/fcm/send/resolves-inside",
      "http://fcm.googleapis.com/fcm/send/plain-http",
      "https://fcm.googleapis.com:8443/fcm/send/a",
      "https://169.254.169.254/latest/meta-data",
      "https://[::ffff:127.0.0.1]/",
      // Public, https, and nobody's push service.
      "https://push.example.test/a",
      "https://example.com/hook",
      "https://fcm.googleapis.com.example.test/a",
      "https://notpush.apple.com/a",
      "not a url",
    ]) {
      expect(await saveSubscription({ endpoint, keys }), endpoint).toBe(false);
    }
    expect(
      await saveSubscription({ endpoint: "https://fcm.googleapis.com/fcm/send/a", keys: { p256dh: "x", auth: "y" } }),
    ).toBe(false);
    expect(await prisma.pushSubscription.count()).toBe(0);
  });

  it("accepts every browser's push service", async () => {
    const { member } = await createHomeWithMembers();
    await signIn(member);

    for (const endpoint of [
      "https://fcm.googleapis.com/fcm/send/chrome",
      "https://web.push.apple.com/QGt-safari",
      "https://api.push.apple.com/3/device/abc",
      "https://updates.push.services.mozilla.com/wpush/v2/firefox",
      "https://wns2-par02p.notify.windows.com/w/?token=edge",
    ]) {
      expect(await saveSubscription({ endpoint, keys }), endpoint).toBe(true);
    }
    expect(await prisma.pushSubscription.count()).toBe(5);
  });

  it("turns an anonymous caller away", async () => {
    await expectRedirectToLogin(() =>
      saveSubscription({ endpoint: "https://fcm.googleapis.com/fcm/send/a", keys }),
    );
    expect(await prisma.pushSubscription.count()).toBe(0);
  });
});

describe("removing a device", () => {
  it("removes the caller's own subscription", async () => {
    const { member } = await createHomeWithMembers();
    await subscribe(member.id, "https://fcm.googleapis.com/fcm/send/mine");
    await signIn(member);

    await removeSubscription("https://fcm.googleapis.com/fcm/send/mine");

    expect(await prisma.pushSubscription.count()).toBe(0);
  });

  it("cannot switch off someone else's notifications", async () => {
    // Regression: this used to delete by endpoint alone, so any signed-in account
    // could unsubscribe another person's device.
    const { member } = await createHomeWithMembers();
    const other = await createUser({});
    await subscribe(member.id, "https://fcm.googleapis.com/fcm/send/victim");
    await signIn(other);

    await removeSubscription("https://fcm.googleapis.com/fcm/send/victim");

    expect(await prisma.pushSubscription.count()).toBe(1);
    expect((await prisma.pushSubscription.findFirstOrThrow()).userId).toBe(member.id);
  });

  it("cannot reach a subscription belonging to another home", async () => {
    const theirs = await createHomeWithMembers();
    const ours = await createHomeWithMembers();
    await subscribe(theirs.member.id, "https://fcm.googleapis.com/fcm/send/neighbour");
    await signIn(ours.member);

    await removeSubscription("https://fcm.googleapis.com/fcm/send/neighbour");

    expect(await prisma.pushSubscription.count()).toBe(1);
  });
});

describe("the test notification", () => {
  it("is limited per person, and sends nothing past it", async () => {
    const { member } = await createHomeWithMembers();
    await signIn(member);

    for (let i = 0; i < attemptsAllowed("test-push"); i++) expect(await sendTestPush()).toBe(1);
    sendPushToUsers.mockClear();

    expect(await sendTestPush()).toBe(-1);
    expect(sendPushToUsers).not.toHaveBeenCalled();
  });

  it("only ever targets the caller", async () => {
    const { member } = await createHomeWithMembers();
    await signIn(member);

    await sendTestPush();

    expect(sendPushToUsers).toHaveBeenCalledWith([member.id], expect.anything());
  });
});
