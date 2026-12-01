/**
 * The push services this server will send to.
 *
 * A subscription's endpoint arrives from the browser as an argument anybody signed in
 * can send, and the server POSTs to it every morning and at the end of every cook-mode
 * timer. Holding it to "https on the public internet" (`assertPublicUrl`) still let it be
 * any public host at all — a way to have this server knock on somebody else's door on a
 * schedule. Every browser that can install this app hands out an endpoint on one of a
 * handful of hosts, so only those are accepted: Chrome, Edge-on-Android, Samsung and
 * Opera on FCM, Safari on Apple's, Firefox on Mozilla's, Edge on Windows' WNS.
 *
 * Checked when a subscription is saved (`saveSubscription`) and again when one is sent to
 * (`sendPushToUsers`, which deletes one that fails), so a row stored before the rule —
 * or written by anything else — is never posted to either.
 */
const PUSH_HOSTS = new Set(["fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com"]);
const PUSH_HOST_SUFFIXES = [".push.apple.com", ".notify.windows.com"];

export function isKnownPushService(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.port !== "" || url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  return PUSH_HOSTS.has(host) || PUSH_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
}
