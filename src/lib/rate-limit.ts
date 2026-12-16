import { createHash } from "crypto";
import { headers } from "next/headers";
import { prisma } from "./prisma";

const WINDOW_MS = 15 * 60 * 1000;

/**
 * How many attempts a scope allows in `WINDOW_MS`. Eight is the guess-a-password number,
 * and is right for anything guarding a secret.
 *
 * `prepare` is not guarding anything: it counts saves that go to the model, and a save
 * over it does not fail — it stores the recipe as written and clears its cooking-mode
 * breakdown, which nobody is told about. A household tidying a shelf of old recipes in
 * one evening reached eight honestly, so it is set where only a loop would reach it. The
 * money is bounded elsewhere, by the home's monthly allowance (`overMonthlyLimit`).
 *
 * `cook-timer` counts timers scheduled to ring on a locked phone, each one a QStash
 * message out of a daily quota the whole installation shares. A dinner with five timed
 * steps, some restarted, is a dozen; going over is silent too — the timer still counts
 * in the page, it just cannot ring with the page closed.
 *
 * `photo` counts pictures uploaded. Each is up to a megabyte and a half stored in Postgres,
 * and the upload is the one write in the app that size; sixty in a quarter of an hour is
 * a household photographing its whole cupboard, and nothing short of a loop goes past it.
 *
 * `knit-pattern` counts PDF patterns started (up to 40 MB each, in Postgres): thirty in a
 * quarter of an hour is somebody sharing a folder of them, and only a loop goes past it.
 * `knit-read` (a pattern read into steps by the model) keeps the default eight: each is a
 * paid call over a whole PDF, and a pattern is read once. `yarn-label` (a band photographed
 * and read) allows thirty: a stash is typed in skein by skein, a bag of twelve at a time.
 *
 * `nemlig-search` counts presses that search Nemlig — a list opened for review, and each
 * "search again" on one row of it, which a fussy shop does a dozen times. `nemlig-send`
 * counts baskets filled. Both guard somebody else's service rather than a secret, so
 * going over says so and costs nothing but a wait. The Nemlig *login* on `/settings` is
 * guarding a password, and keeps the default eight (`nemlig-login`).
 *
 * `join-link` counts accounts made through one invitation link from anywhere; a link
 * can bring in ten people, and only a loop goes past twenty. `signup` (accounts made
 * from one address) keeps the default eight.
 *
 * `test-push` counts presses of "Send test notification", which posts to a push service
 * on every press; the default eight is plenty for somebody checking their phone works.
 */
const MAX_ATTEMPTS: Record<string, number> = {
  prepare: 30,
  "cook-timer": 40,
  "aisle-sort": 40,
  photo: 60,
  "knit-pattern": 30,
  "yarn-label": 30,
  "nemlig-search": 80,
  "nemlig-send": 20,
  "join-link": 20,
};
const DEFAULT_MAX_ATTEMPTS = 8;

export function attemptsAllowed(scope: string): number {
  return MAX_ATTEMPTS[scope] ?? DEFAULT_MAX_ATTEMPTS;
}

/**
 * Attempts are keyed by a hash of scope + client IP + identifier, so the table never
 * holds a raw address or email. Counting in the database rather than in memory means the
 * limit still holds when the app runs across several serverless instances.
 */
async function attemptKey(scope: string, identifier: string) {
  const headerList = await headers();
  // Vercel's own header first: it is set by the platform and cannot be supplied by the
  // caller. `x-forwarded-for`'s first entry is only as honest as whatever sits in front
  // of the app, and a key the client can vary is a limit it can step round.
  const forwarded =
    headerList.get("x-vercel-forwarded-for") ?? headerList.get("x-real-ip") ?? headerList.get("x-forwarded-for") ?? "";
  const ip = forwarded.split(",")[0]?.trim() || "unknown";
  return createHash("sha256")
    .update(`${scope}:${ip}:${identifier.trim().toLowerCase()}`)
    .digest("hex");
}

export type RateLimitResult = { allowed: true } | { allowed: false; retryAfterMinutes: number };

/** Whether `key` has had more than `allowed` attempts in the last `windowMs`. */
async function verdict(key: string, windowMs: number, allowed: number, inclusive: boolean): Promise<RateLimitResult> {
  const since = new Date(Date.now() - windowMs);
  const attempts = await prisma.loginAttempt.findMany({
    where: { key, createdAt: { gte: since } },
    orderBy: { createdAt: "asc" },
    select: { createdAt: true },
  });

  if (inclusive ? attempts.length <= allowed : attempts.length < allowed) return { allowed: true };

  const oldest = attempts[0]!.createdAt.getTime();
  const retryAfterMs = Math.max(0, oldest + windowMs - Date.now());
  return { allowed: false, retryAfterMinutes: Math.max(1, Math.ceil(retryAfterMs / 60000)) };
}

export async function checkRateLimit(scope: string, identifier: string): Promise<RateLimitResult> {
  return verdict(await attemptKey(scope, identifier), WINDOW_MS, attemptsAllowed(scope), false);
}

/** How long a row is kept: the longest window anything here counts over. */
const KEEP_MS = 60 * 60 * 1000;

async function sweep() {
  // Opportunistic cleanup so the table cannot grow without bound.
  await prisma.loginAttempt
    .deleteMany({ where: { createdAt: { lt: new Date(Date.now() - KEEP_MS) } } })
    .catch(() => {});
}

export async function recordFailedAttempt(scope: string, identifier: string) {
  const key = await attemptKey(scope, identifier);
  await prisma.loginAttempt.create({ data: { key } });
  await sweep();
}

/**
 * Guesses at one account's password allowed in `ACCOUNT_WINDOW_MS`, from anywhere.
 *
 * The per-client key (scope + IP + identifier) stops one machine guessing, and is no
 * obstacle at all to many: a botnet gets eight a quarter-hour per address. This one is
 * keyed on the account alone. It is set well above anything a person mistyping reaches,
 * because it is also the one an attacker can use to lock the real owner out for an hour.
 */
export const ACCOUNT_MAX_ATTEMPTS = 30;
export const ACCOUNT_WINDOW_MS = 60 * 60 * 1000;

/**
 * Scopes that guess at the same password share one account-wide count: joining with an
 * existing account asks for its login password, so twenty-nine guesses through the
 * login form and twenty-nine through an invitation link are fifty-eight at one secret.
 */
const SAME_PASSWORD_AS: Record<string, string> = { join: "login" };

/** The account-wide key: the password's scope and the identifier, no IP, hashed like the other. */
function accountKey(scope: string, identifier: string) {
  const family = SAME_PASSWORD_AS[scope] ?? scope;
  return createHash("sha256")
    .update(`${family}:account:${identifier.trim().toLowerCase()}`)
    .digest("hex");
}

export type PasswordAttempt =
  | {
      allowed: true;
      /** The password was right: this client's failures are forgotten, and so is this try. */
      accepted: () => Promise<void>;
      /** The check never happened (the far end was down): this try does not count. */
      release: () => Promise<void>;
    }
  | { allowed: false; retryAfterMinutes: number };

/**
 * One password check, counted **before** the password is looked at.
 *
 * Checking the count and writing a failure only once the password had proved wrong let
 * every guess sent at the same moment read the same count and pass: twenty requests at
 * once were twenty guesses, whatever the limit said. Here the attempt is written first and
 * the count read after, so of any burst at most the limit's worth see themselves inside
 * it; one refused takes its rows back out, so hammering a locked door does not keep it
 * locked. Counted twice — per client (`attemptsAllowed(scope)` a quarter-hour) and per
 * account from anywhere (`ACCOUNT_MAX_ATTEMPTS` an hour) — and refused if either is over.
 * A wrong password leaves both rows standing; a right one calls `accepted`.
 */
export async function takePasswordAttempt(scope: string, identifier: string): Promise<PasswordAttempt> {
  const clientKey = await attemptKey(scope, identifier);
  const ownerKey = accountKey(scope, identifier);
  const rows = await prisma.$transaction([
    prisma.loginAttempt.create({ data: { key: clientKey }, select: { id: true } }),
    prisma.loginAttempt.create({ data: { key: ownerKey }, select: { id: true } }),
  ]);
  const ids = rows.map((row) => row.id);
  const forget = () => prisma.loginAttempt.deleteMany({ where: { id: { in: ids } } }).then(() => {});

  const verdicts = await Promise.all([
    verdict(clientKey, WINDOW_MS, attemptsAllowed(scope), true),
    verdict(ownerKey, ACCOUNT_WINDOW_MS, ACCOUNT_MAX_ATTEMPTS, true),
  ]);
  const refused = verdicts.filter((one) => !one.allowed);
  if (refused.length) {
    await forget();
    return { allowed: false, retryAfterMinutes: Math.max(...refused.map((one) => one.retryAfterMinutes)) };
  }
  await sweep();

  return {
    allowed: true,
    accepted: async () => {
      await prisma.loginAttempt.deleteMany({ where: { OR: [{ key: clientKey }, { id: { in: ids } }] } });
    },
    release: forget,
  };
}
