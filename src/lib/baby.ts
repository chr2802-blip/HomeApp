import { z } from "zod";
import type { BabyEventKind } from "@prisma/client";
import { dayStartInstant, hourInZone, shiftDay } from "./time";

/**
 * The baby log: what each kind of entry carries, and every question the page and the
 * charts ask of a list of them. No database and no clock of its own — `now` is always an
 * argument — so a test can say "ten past three in the night" and mean it.
 *
 * Every entry is a `BabyEvent`: a kind, when it started, when it ended if it lasts, and
 * `details` shaped by the kind. Those details are JSON in the database and are read only
 * through `readBabyDetails`, which answers a well-formed value for anything stored —
 * a field a later version added, or one an older one never wrote, must not take the
 * timeline down with it.
 */

export const BREAST_SIDES = ["LEFT", "RIGHT"] as const;
export type BreastSide = (typeof BREAST_SIDES)[number];

export const FEED_METHODS = ["BREAST", "BOTTLE", "SOLID"] as const;
export type FeedMethod = (typeof FEED_METHODS)[number];

export const BOTTLE_MILKS = ["BREAST_MILK", "FORMULA"] as const;
export type BottleMilk = (typeof BOTTLE_MILKS)[number];

/** Past this, a bottle is a typo rather than a feed. */
export const MAX_BOTTLE_ML = 1000;
/** Past this, a side's minutes are a typo rather than a feed. */
export const MAX_SIDE_SECONDS = 4 * 3600;
export const MAX_FOOD_LENGTH = 80;
export const MAX_NOTE_LENGTH = 500;
export const MAX_BABY_NAME_LENGTH = 60;

/**
 * Sleep that starts in this stretch of the household's day is night sleep, and anything
 * else a nap — unless somebody said otherwise (`SleepDetails.night`). Half past six in the
 * evening (by the household's choice, 2026-12-14) to seven in the morning. Hours as a
 * fraction, so 18.5 is 18:30; `NIGHT_FROM`/`NIGHT_UNTIL` are the same written as a clock.
 * A nap still asleep at `NIGHT_FROM_HOUR` turns into the night there (`nightBeginsAt`).
 */
export const NIGHT_FROM_HOUR = 18.5;
export const NIGHT_UNTIL_HOUR = 7;

/** An hour of the day as a fraction, written "HH:mm". */
function clockOfHour(hour: number): string {
  const minutes = Math.round(hour * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
export const NIGHT_FROM = clockOfHour(NIGHT_FROM_HOUR);
export const NIGHT_UNTIL = clockOfHour(NIGHT_UNTIL_HOUR);

const seconds = z.number().int().min(0).max(MAX_SIDE_SECONDS).catch(0);

/** Past this, the time awake inside one sleep is a typo rather than a night. */
export const MAX_AWAKE_SECONDS = 12 * 3600;

const sleepSchema = z.object({
  /** null is "decide from the time it started" (`isNightSleep`), true or false an override. */
  night: z.boolean().nullable().catch(null),
  /**
   * Seconds the baby was awake inside this sleep — banked by "Carry on sleeping" from the
   * gap since it was stopped, or typed in its sheet. The sleep's own length is its span
   * less this (`sleptMs`); where in the span the waking fell is not kept.
   */
  awake: z.number().int().min(0).max(MAX_AWAKE_SECONDS).catch(0),
  /**
   * While a running sleep is paused — the baby awake for a moment, the sleep not over —
   * the instant the pause began. Carrying on banks the pause into `awake`; ending a paused
   * sleep ends it here, when the baby woke. Only ever set on a sleep with no end.
   */
  pausedAt: z.string().datetime().nullable().catch(null),
});

const breastSchema = z.object({
  method: z.literal("BREAST"),
  /** Seconds fed on each side so far, not counting a side running now. */
  left: seconds,
  right: seconds,
  /** The side being fed on now, if a timer is running. */
  running: z.enum(BREAST_SIDES).nullable().catch(null),
  /** When the running side started: an ISO instant. */
  runningSince: z.iso.datetime().nullable().catch(null),
  /**
   * The side this feed ended on — what the next feed's "start on the other side" is
   * worked out from. Its own field because two totals cannot say which came last.
   */
  lastSide: z.enum(BREAST_SIDES).nullable().catch(null),
});

const bottleSchema = z.object({
  method: z.literal("BOTTLE"),
  milk: z.enum(BOTTLE_MILKS).catch("FORMULA"),
  ml: z.number().int().min(0).max(MAX_BOTTLE_ML).nullable().catch(null),
});

const solidSchema = z.object({
  method: z.literal("SOLID"),
  food: z.string().max(MAX_FOOD_LENGTH).catch(""),
});

const diaperSchema = z.object({
  wet: z.boolean().catch(false),
  dirty: z.boolean().catch(false),
});

export type SleepDetails = z.infer<typeof sleepSchema>;
export type BreastDetails = z.infer<typeof breastSchema>;
export type BottleDetails = z.infer<typeof bottleSchema>;
export type SolidDetails = z.infer<typeof solidSchema>;
export type FeedDetails = BreastDetails | BottleDetails | SolidDetails;
export type DiaperDetails = z.infer<typeof diaperSchema>;

export type BabyDetails =
  | { kind: "SLEEP"; details: SleepDetails }
  | { kind: "FEED"; details: FeedDetails }
  | { kind: "DIAPER"; details: DiaperDetails };

/** A stored entry, as much of it as the questions below need. */
export type BabyEntry = {
  id: string;
  kind: BabyEventKind;
  startedAt: Date;
  endedAt: Date | null;
  details: unknown;
  note?: string | null;
};

const EMPTY_BREAST: BreastDetails = {
  method: "BREAST",
  left: 0,
  right: 0,
  running: null,
  runningSince: null,
  lastSide: null,
};

/**
 * The details of a stored entry, made well-formed. A feed whose method is missing or
 * unknown is read as a bottle of unknown size rather than thrown away — it was still a
 * feed, and the "time since the last feed" is the number at 3 a.m. that matters.
 */
export function readBabyDetails(kind: "SLEEP", raw: unknown): { kind: "SLEEP"; details: SleepDetails };
export function readBabyDetails(kind: "FEED", raw: unknown): { kind: "FEED"; details: FeedDetails };
export function readBabyDetails(kind: "DIAPER", raw: unknown): { kind: "DIAPER"; details: DiaperDetails };
export function readBabyDetails(kind: BabyEventKind, raw: unknown): BabyDetails;
export function readBabyDetails(kind: BabyEventKind, raw: unknown): BabyDetails {
  const value = raw && typeof raw === "object" ? raw : {};
  switch (kind) {
    case "SLEEP":
      return { kind, details: sleepSchema.parse({ night: null, awake: 0, pausedAt: null, ...value }) };
    case "DIAPER":
      return { kind, details: diaperSchema.parse(value) };
    case "FEED": {
      const method = (value as { method?: unknown }).method;
      if (method === "BREAST") return { kind, details: breastSchema.parse({ ...EMPTY_BREAST, ...value }) };
      if (method === "SOLID") return { kind, details: solidSchema.parse({ food: "", ...value }) };
      return { kind, details: bottleSchema.parse({ milk: "FORMULA", ml: null, ...value, method: "BOTTLE" }) };
    }
  }
}

/** What a feed was, for an entry known to be one. */
export function feedMethodOf(entry: BabyEntry): FeedMethod | null {
  if (entry.kind !== "FEED") return null;
  return (readBabyDetails("FEED", entry.details).details as FeedDetails).method;
}

/**
 * Whether a sleep *started* as night sleep: the override where somebody chose, and
 * otherwise whether it started between `NIGHT_FROM_HOUR` and `NIGHT_UNTIL_HOUR` on the
 * household's clock. A sleep that started as a nap can still turn into the night partway
 * through — `nightBeginsAt` says where.
 */
export function isNightSleep(startedAt: Date, override: boolean | null): boolean {
  if (override !== null) return override;
  const hour = hourInZone(startedAt);
  return hour >= NIGHT_FROM_HOUR || hour < NIGHT_UNTIL_HOUR;
}

/**
 * Where in a sleep from `startedAt` to `end` the night begins, as an instant: `startedAt`
 * for a sleep that is night all through, null for one that is a nap all through, and
 * otherwise `NIGHT_FROM_HOUR` on the day it started — a nap from 18:15 still asleep at
 * 23:00 is a quarter hour of nap and the rest night (by the household's choice,
 * 2026-12-14). Only the evening splits: a night sleep running past seven in the morning
 * stays night, so a lie-in never becomes a nap. An override is the whole sleep's.
 */
export function nightBeginsAt(startedAt: Date, end: Date, override: boolean | null): Date | null {
  if (isNightSleep(startedAt, override)) return startedAt;
  if (override !== null) return null;
  // Between seven and half past six no clock change falls, so the wall-clock hours are real ones.
  const evening = startedAt.getTime() + (NIGHT_FROM_HOUR - hourInZone(startedAt)) * 3_600_000;
  return end.getTime() > evening ? new Date(evening) : null;
}

/** `nightBeginsAt` for a stored sleep, a running one cut at `now`. */
export function sleepNightBegins(entry: BabyEntry, now: Date): Date | null {
  return nightBeginsAt(entry.startedAt, endOf(entry, now), readBabyDetails("SLEEP", entry.details).details.night);
}

/** Whether a sleep is mostly night — what one word for the whole of it says. */
export function isMostlyNight(entry: BabyEntry, now: Date): boolean {
  const night = sleepNightBegins(entry, now);
  if (!night) return false;
  const end = endOf(entry, now).getTime();
  return end - night.getTime() >= night.getTime() - entry.startedAt.getTime();
}

/**
 * A stretch of a sleep (hours from some midnight, as `clipToDay` gives) cut where the night
 * begins: the nap part first, then the night part, either left out where it is empty.
 * `nightAt` is the same kind of hour as `from` and `to`, or null for no night at all.
 */
export function splitAtNight(
  clip: { from: number; to: number },
  nightAt: number | null,
): { from: number; to: number; night: boolean }[] {
  if (nightAt === null || nightAt >= clip.to) return [{ ...clip, night: false }];
  if (nightAt <= clip.from) return [{ ...clip, night: true }];
  return [
    { from: clip.from, to: nightAt, night: false },
    { from: nightAt, to: clip.to, night: true },
  ];
}

/** Seconds fed on one side, counting a timer running on it now. */
export function sideSeconds(details: BreastDetails, side: BreastSide, now: Date): number {
  const stored = side === "LEFT" ? details.left : details.right;
  if (details.running !== side || !details.runningSince) return stored;
  const since = Date.parse(details.runningSince);
  return stored + Math.max(0, Math.floor((now.getTime() - since) / 1000));
}

/**
 * A breast feed's timer moved to `side` (or stopped, for null): what was running is
 * banked into its side's total first, so no second is counted twice or lost however
 * often the sides are swapped.
 */
export function switchBreastSide(details: BreastDetails, side: BreastSide | null, now: Date): BreastDetails {
  const banked: BreastDetails = {
    ...details,
    left: Math.min(MAX_SIDE_SECONDS, sideSeconds(details, "LEFT", now)),
    right: Math.min(MAX_SIDE_SECONDS, sideSeconds(details, "RIGHT", now)),
    running: null,
    runningSince: null,
  };
  if (side === null) return banked;
  return { ...banked, running: side, runningSince: now.toISOString(), lastSide: side };
}

/** The side the last breast feed ended on, which is the one *not* to start with. */
export function lastBreastSide(entries: readonly BabyEntry[]): BreastSide | null {
  const feeds = entries
    .filter((entry) => feedMethodOf(entry) === "BREAST")
    .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
  for (const feed of feeds) {
    const details = readBabyDetails("FEED", feed.details).details as BreastDetails;
    if (details.lastSide) return details.lastSide;
  }
  return null;
}

/** The other side. */
export function otherSide(side: BreastSide): BreastSide {
  return side === "LEFT" ? "RIGHT" : "LEFT";
}

/**
 * How long after a breast feed or a sleep was stopped it can still be carried on as the
 * same one — the baby put down for a nappy, or asleep again after a short waking. Past
 * this it is a new one. Carrying on is only ever offered: a new one can be started
 * inside the window all the same.
 */
export const RESUME_WITHIN_MS = 30 * 60_000;

/** The newest of `timers` if it was stopped inside the window, and none of them is running. */
function resumable(timers: BabyEntry[], now: Date): BabyEntry | null {
  if (timers.some((entry) => !entry.endedAt)) return null;
  const newest = [...timers].sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())[0];
  if (!newest?.endedAt) return null;
  const since = now.getTime() - newest.endedAt.getTime();
  return since >= 0 && since <= RESUME_WITHIN_MS ? newest : null;
}

/** The breast feed "Carry on" would pick up again, if any. */
export function resumableFeed(entries: readonly BabyEntry[], now: Date): BabyEntry | null {
  return resumable(entries.filter((entry) => feedMethodOf(entry) === "BREAST"), now);
}

/** The sleep "Carry on sleeping" would pick up again, if any. */
export function resumableSleep(entries: readonly BabyEntry[], now: Date): BabyEntry | null {
  return resumable(entries.filter((entry) => entry.kind === "SLEEP"), now);
}

/** Seconds a sleep was awake inside itself; zero for anything else. */
function awakeSeconds(entry: BabyEntry): number {
  return entry.kind === "SLEEP" ? readBabyDetails("SLEEP", entry.details).details.awake : 0;
}

/** When a running sleep was paused, or null where it is not. */
function sleepPausedAt(entry: BabyEntry): Date | null {
  if (entry.kind !== "SLEEP" || entry.endedAt) return null;
  const at = readBabyDetails("SLEEP", entry.details).details.pausedAt;
  return at ? new Date(at) : null;
}

/**
 * How long a sleep was actually asleep: its span, less the time awake inside it — and,
 * while it is paused, less the pause so far, so a paused sleep's clock stands still.
 */
export function sleptMs(entry: BabyEntry, now: Date): number {
  const end = sleepPausedAt(entry) ?? endOf(entry, now);
  return Math.max(0, end.getTime() - entry.startedAt.getTime() - awakeSeconds(entry) * 1000);
}

/** A running sleep's details paused at `now`, or carried on from a pause with it banked. */
export function pauseSleepDetails(details: SleepDetails, paused: boolean, now: Date): SleepDetails {
  if (paused) return details.pausedAt ? details : { ...details, pausedAt: now.toISOString() };
  if (!details.pausedAt) return details;
  const gap = Math.max(0, Math.floor((now.getTime() - Date.parse(details.pausedAt)) / 1000));
  return { ...details, pausedAt: null, awake: Math.min(MAX_AWAKE_SECONDS, details.awake + gap) };
}

/** Whether an entry is a timer still going: a sleep or a breast feed with no end yet. */
export function isRunning(entry: BabyEntry): boolean {
  if (entry.endedAt) return false;
  return entry.kind === "SLEEP" || feedMethodOf(entry) === "BREAST";
}

/** When an entry ended, for reading — a running one ends now, and a moment ends as it starts. */
export function endOf(entry: BabyEntry, now: Date): Date {
  if (entry.endedAt) return entry.endedAt;
  return isRunning(entry) ? now : entry.startedAt;
}

/**
 * What the top of the page says about sleep: asleep since a moment, awake since one, or
 * nothing yet. A sleep still running wins over any later entry, since a nappy changed in
 * the dark does not wake anybody in the log.
 */
export type SleepState =
  | { asleep: true; since: Date; sleptMs: number; pausedAt: Date | null }
  | { asleep: false; since: Date }
  | null;

export function sleepState(entries: readonly BabyEntry[], now: Date): SleepState {
  const sleeps = entries.filter((entry) => entry.kind === "SLEEP" && entry.startedAt <= now);
  const running = sleeps
    .filter((entry) => !entry.endedAt)
    .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())[0];
  if (running) return { asleep: true, since: running.startedAt, sleptMs: sleptMs(running, now), pausedAt: sleepPausedAt(running) };
  const lastEnd = sleeps
    .map((entry) => entry.endedAt!)
    .sort((a, b) => b.getTime() - a.getTime())[0];
  return lastEnd ? { asleep: false, since: lastEnd } : null;
}

/**
 * The last feed, as the tile at the top reads it: what kind it was, whether it is still
 * going, and the moment "how long since" counts from. A breast feed counts from when it
 * *ended* — the gap between feeds is the question at 3 a.m., and a 40-minute feed would
 * otherwise eat 40 minutes of it — while a bottle or solids, a moment with no end, counts
 * from when it was given. A feed still running is always the last one. Null for none.
 */
export function lastFeed(
  entries: readonly BabyEntry[],
  now: Date,
): { method: FeedMethod; running: boolean; at: Date } | null {
  let last: { method: FeedMethod; running: boolean; at: Date } | null = null;
  for (const entry of entries) {
    if (entry.kind !== "FEED" || entry.startedAt > now) continue;
    const method = feedMethodOf(entry)!;
    const running = isRunning(entry);
    const at = method === "BREAST" && entry.endedAt ? entry.endedAt : entry.startedAt;
    if (last?.running && !running) continue;
    if (!last || (running && !last.running) || at > last.at) last = { method, running, at };
  }
  return last;
}

/** The instants a day in the household's zone runs between, the end exclusive. */
export function dayBounds(day: string): { start: Date; end: Date } {
  return { start: dayStartInstant(day), end: dayStartInstant(shiftDay(day, 1)) };
}

/**
 * The part of an entry that falls on a day, as hours from that day's midnight — the
 * timeline strip's and the sleep chart's one question. A sleep from 22:00 to 06:00 is
 * two hours on the first day and six on the second; a running one is cut at `now`.
 * Null when none of it falls on the day.
 */
export function clipToDay(
  entry: BabyEntry,
  day: string,
  now: Date,
  // The day's bounds, where a caller walking many entries over one day has them already:
  // working them out is a time-zone conversion, and it was most of a month's charts.
  bounds: { start: Date; end: Date } = dayBounds(day),
): { from: number; to: number } | null {
  const { start, end } = bounds;
  const from = Math.max(entry.startedAt.getTime(), start.getTime());
  const to = Math.min(endOf(entry, now).getTime(), end.getTime());
  if (to < from || from >= end.getTime() || to < start.getTime()) return null;
  const hours = (instant: number) => (instant - start.getTime()) / 3_600_000;
  return { from: hours(from), to: hours(to) };
}

/** The entries with any part on a day, newest first — a running one always on top. */
export function entriesOn(entries: readonly BabyEntry[], day: string, now: Date): BabyEntry[] {
  return entries
    .filter((entry) => clipToDay(entry, day, now) !== null)
    .sort((a, b) => {
      const running = Number(isRunning(b)) - Number(isRunning(a));
      return running || b.startedAt.getTime() - a.startedAt.getTime();
    });
}

/** How many nappies were changed on a day. */
export function diapersOn(entries: readonly BabyEntry[], day: string): number {
  const { start, end } = dayBounds(day);
  return entries.filter((entry) => entry.kind === "DIAPER" && entry.startedAt >= start && entry.startedAt < end)
    .length;
}

/**
 * The solids this baby has been given, most often first — what the food field offers
 * before anything is typed. Spelled as last written, compared without case.
 */
export function solidSuggestions(entries: readonly BabyEntry[], limit = 8): string[] {
  const counts = new Map<string, { name: string; count: number; last: number }>();
  for (const entry of entries) {
    if (feedMethodOf(entry) !== "SOLID") continue;
    const food = (readBabyDetails("FEED", entry.details).details as SolidDetails).food.trim();
    if (!food) continue;
    const key = food.toLocaleLowerCase();
    const seen = counts.get(key);
    const at = entry.startedAt.getTime();
    if (!seen) counts.set(key, { name: food, count: 1, last: at });
    else counts.set(key, { name: at > seen.last ? food : seen.name, count: seen.count + 1, last: Math.max(at, seen.last) });
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count || b.last - a.last)
    .slice(0, limit)
    .map((entry) => entry.name);
}

