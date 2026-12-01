import { sendNotification, setVapidDetails } from "web-push";
import { prisma } from "./prisma";
import { isKnownPushService } from "./push-endpoint";

let configured = false;

/**
 * How long one push service may take to accept a message. web-push sets no limit of its
 * own, so a push service that stopped answering held the reminder job — which sends to
 * every due task's household in one run — until the platform killed it, and the rows
 * saying who had been told were never written.
 */
export const PUSH_TIMEOUT_MS = 10_000;

function configure() {
  if (configured) return true;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT ?? "mailto:admin@example.com";
  if (!publicKey || !privateKey) return false;
  setVapidDetails(subject, publicKey, privateKey);
  configured = true;
  return true;
}

export type StoredPushSubscription = { id: string; userId: string; endpoint: string; p256dh: string; auth: string };

/**
 * Sends one notification to every device of `userIds`.
 *
 * `subscriptions`, when given, are those people's devices already read — the reminder
 * job reads every device of every household it is about to notify in one query, rather
 * than once per send. Only the ones belonging to `userIds` are used either way.
 */
export async function sendPushToUsers(
  userIds: string[],
  payload: {
    title: string;
    body: string;
    url?: string;
    /** A notification with the same tag replaces the one before it rather than stacking. */
    tag?: string;
    /** Stays on screen until it is dealt with, where the platform honours it. */
    requireInteraction?: boolean;
  },
  preloaded?: readonly StoredPushSubscription[],
) {
  if (!configure() || userIds.length === 0) return 0;

  const wanted = new Set(userIds);
  const subscriptions = preloaded
    ? preloaded.filter((sub) => wanted.has(sub.userId))
    : await prisma.pushSubscription.findMany({ where: { userId: { in: userIds } } });

  let delivered = 0;
  await Promise.all(
    subscriptions.map(async (sub) => {
      // Never posted to a host that is not a browser's push service, however the row got
      // here (`push-endpoint.ts`); it can never be delivered, so it goes.
      if (!isKnownPushService(sub.endpoint)) {
        await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => {});
        return;
      }
      try {
        await sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify(payload),
          { timeout: PUSH_TIMEOUT_MS },
        );
        delivered++;
      } catch (error) {
        const statusCode = (error as { statusCode?: number }).statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => {});
        }
      }
    }),
  );

  return delivered;
}
