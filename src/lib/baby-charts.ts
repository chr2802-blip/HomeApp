import { clipToDay, dayBounds, endOf, sleptMs, feedMethodOf, readBabyDetails, sleepNightBegins, splitAtNight, type BabyEntry, type FeedMethod } from "./baby";
import { shiftDay } from "./time";

/**
 * What the baby log's charts draw, worked out from the entries and nothing else. Every
 * number is per day in the household's zone, and a sleep is counted on each day it
 * covers — a night from 22:00 to 06:00 is two hours on one row and six on the next — so
 * a row and its total always agree.
 */

export const CHART_PERIODS = ["day", "week", "month"] as const;
export type ChartPeriod = (typeof CHART_PERIODS)[number];

/** How many days each period draws, ending on the day it is anchored to. */
export const PERIOD_DAYS: Record<ChartPeriod, number> = { day: 1, week: 7, month: 30 };

export function readPeriod(raw: string | undefined): ChartPeriod {
  return (CHART_PERIODS as readonly string[]).includes(raw ?? "") ? (raw as ChartPeriod) : "week";
}

/** The days a period covers, oldest first, ending on `anchor`. */
export function periodDays(anchor: string, period: ChartPeriod): string[] {
  const count = PERIOD_DAYS[period];
  return Array.from({ length: count }, (_, index) => shiftDay(anchor, index - count + 1));
}

export type SleepBlock = { from: number; to: number; night: boolean };
export type Mark = { at: number };
export type FeedMark = Mark & { method: FeedMethod };

export type DayChart = {
  day: string;
  sleep: SleepBlock[];
  feeds: FeedMark[];
  diapers: Mark[];
  nightHours: number;
  napHours: number;
  /**
   * 24 less the sleep on a day that is over (the days the clocks change included), and on
   * today the hours so far less the sleep — the hours still to come are nobody's yet. Zero
   * on a day with nothing logged, which is a day before the log began rather than a day
   * spent awake. The chart draws each bar against 24 hours, so today's stops where now is.
   */
  awakeHours: number;
  feedCount: number;
  ml: number;
  diaperCount: number;
  dirtyCount: number;
};

/** One row of every chart: where the sleep, the feeds and the nappies fell on a day. */
export function chartDay(entries: readonly BabyEntry[], day: string, now: Date): DayChart {
  const row: DayChart = {
    day,
    sleep: [],
    feeds: [],
    diapers: [],
    nightHours: 0,
    napHours: 0,
    awakeHours: 0,
    feedCount: 0,
    ml: 0,
    diaperCount: 0,
    dirtyCount: 0,
  };
  const bounds = dayBounds(day);
  const start = bounds.start.getTime();
  const end = bounds.end.getTime();
  for (const entry of entries) {
    // Most entries are on another day; ruling them out is two comparisons.
    if (entry.startedAt.getTime() >= end || (entry.endedAt !== null && entry.endedAt.getTime() < start)) continue;
    const clip = clipToDay(entry, day, now, bounds);
    if (!clip) continue;
    if (entry.kind === "SLEEP") {
      // A nap still asleep at half past six is two blocks: the nap, then the night.
      const nightAt = sleepNightBegins(entry, now);
      const blocks = splitAtNight(clip, nightAt === null ? null : (nightAt.getTime() - start) / 3_600_000);
      // Time awake inside a sleep is not placed, so each block keeps its share of it.
      const span = endOf(entry, now).getTime() - entry.startedAt.getTime();
      const share = span > 0 ? sleptMs(entry, now) / span : 1;
      for (const block of blocks) {
        row.sleep.push(block);
        const hours = (block.to - block.from) * share;
        if (block.night) row.nightHours += hours;
        else row.napHours += hours;
      }
      continue;
    }
    // A feed belongs to the day it began on, not to every day its timer touched.
    if (entry.startedAt.getTime() < start) continue;
    if (entry.kind === "FEED") {
      const method = feedMethodOf(entry)!;
      row.feeds.push({ at: clip.from, method });
      row.feedCount += 1;
      const details = readBabyDetails("FEED", entry.details).details;
      if (details.method === "BOTTLE" && details.ml) row.ml += details.ml;
    } else {
      const details = readBabyDetails("DIAPER", entry.details).details;
      row.diapers.push({ at: clip.from });
      row.diaperCount += 1;
      if (details.dirty) row.dirtyCount += 1;
    }
  }
  if (row.sleep.length + row.feedCount + row.diaperCount > 0) {
    const hours = now.getTime() < end ? (now.getTime() - start) / 3_600_000 : 24;
    row.awakeHours = Math.max(0, hours - row.nightHours - row.napHours);
  }
  row.sleep.sort((a, b) => a.from - b.from);
  row.feeds.sort((a, b) => a.at - b.at);
  row.diapers.sort((a, b) => a.at - b.at);
  return row;
}

export type PeriodSummary = {
  days: DayChart[];
  /**
   * The median per day, over the days that have anything logged — a day before the log
   * began is not a zero. A median rather than a mean, so one bad night does not move it.
   * `sleepHours` is the median of the days' totals, so it need not be night plus nap.
   */
  typical: { sleepHours: number; nightHours: number; napHours: number; feedCount: number; ml: number; diaperCount: number };
  /**
   * The middle day of the period, as a row of its own — null where fewer than two days
   * have anything logged, since the median of one day is that day.
   */
  median: DayChart | null;
  /** The longest day of sleep in the period, for the bars' scale. */
  maxSleep: number;
  maxDiapers: number;
};

export function summarise(entries: readonly BabyEntry[], days: readonly string[], now: Date): PeriodSummary {
  const charts = days.map((day) => chartDay(entries, day, now));
  const logged = charts.filter((row) => row.sleep.length + row.feedCount + row.diaperCount > 0);
  const middle = (pick: (row: DayChart) => number) => median(logged.map(pick));
  return {
    days: charts,
    typical: {
      sleepHours: middle((row) => row.nightHours + row.napHours),
      nightHours: middle((row) => row.nightHours),
      napHours: middle((row) => row.napHours),
      feedCount: middle((row) => row.feedCount),
      ml: middle((row) => row.ml),
      diaperCount: middle((row) => row.diaperCount),
    },
    median: medianDay(logged),
    maxSleep: Math.max(0, ...charts.map((row) => row.nightHours + row.napHours)),
    maxDiapers: Math.max(0, ...charts.map((row) => row.diaperCount)),
  };
}

/** The middle value, the mean of the two middle ones for an even count; 0 for none. */
export function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

/** How finely the median day's sleep is placed on the clock: quarter hours. */
export const MEDIAN_SLOT_HOURS = 0.25;

/**
 * The typical day of a set of days, every figure its median over them. On the clock the
 * baby is asleep in a quarter hour where more than half of the days were — so a nap that
 * moves about by half an hour still shows, where an average would smear it thin — and it
 * is a night where most of those sleeps were. The n-th feed or nappy sits at the median
 * time of the days' n-th, for as many as the median day has.
 */
function medianDay(days: readonly DayChart[]): DayChart | null {
  if (days.length < 2) return null;
  const sleep: SleepBlock[] = [];
  for (let from = 0; from < 24; from += MEDIAN_SLOT_HOURS) {
    const middle = from + MEDIAN_SLOT_HOURS / 2;
    const asleep = days
      .map((row) => row.sleep.find((block) => block.from <= middle && middle < block.to))
      .filter((block): block is SleepBlock => block !== undefined);
    if (asleep.length * 2 <= days.length) continue;
    const night = asleep.filter((block) => block.night).length * 2 >= asleep.length;
    const last = sleep.at(-1);
    if (last && last.to === from && last.night === night) last.to = from + MEDIAN_SLOT_HOURS;
    else sleep.push({ from, to: from + MEDIAN_SLOT_HOURS, night });
  }
  // Each mark keeps the kind of the day's own mark nearest the median time — a bottle stays a bottle.
  const typicalMarks = <T extends Mark>(lists: readonly (readonly T[])[], count: number): T[] =>
    Array.from({ length: count }, (_, index) => {
      const nth = lists.map((list) => list[index]).filter((mark): mark is T => mark !== undefined);
      const at = median(nth.map((mark) => mark.at));
      const nearest = nth.reduce((best, mark) => (Math.abs(mark.at - at) < Math.abs(best.at - at) ? mark : best));
      return { ...nearest, at };
    });
  const feedCount = Math.round(median(days.map((row) => row.feedCount)));
  const diaperCount = Math.round(median(days.map((row) => row.diaperCount)));
  return {
    day: "median",
    sleep,
    feeds: typicalMarks(days.map((row) => row.feeds), feedCount),
    diapers: typicalMarks(days.map((row) => row.diapers), diaperCount),
    nightHours: median(days.map((row) => row.nightHours)),
    napHours: median(days.map((row) => row.napHours)),
    awakeHours: median(days.map((row) => row.awakeHours)),
    feedCount,
    ml: median(days.map((row) => row.ml)),
    diaperCount,
    dirtyCount: Math.round(median(days.map((row) => row.dirtyCount))),
  };
}

/** How many nights the bedtime and waking trend takes its median over. */
export const TREND_NIGHTS = 7;

/**
 * One night: when it began, as hours from the midnight of the evening's day (past 24 once
 * it is after midnight), and when it ended, as hours from the next midnight. A night is
 * every night sleep that began between noon on that day and noon the next — so the
 * wakings in between, logged as sleeps of their own, are still one night — begun at its
 * first sleep and over at its last. `wake` is null while the last sleep is still running.
 */
export type Night = { day: string; bed: number | null; wake: number | null };

export function nightOf(entries: readonly BabyEntry[], day: string, now: Date): Night {
  const noon = dayBounds(day).start.getTime() + 12 * 3_600_000;
  const nextNoon = dayBounds(shiftDay(day, 1)).start.getTime() + 12 * 3_600_000;
  // A sleep counts from where its night begins: a nap from 18:15 that carried on into the
  // night went to bed, for the night, at half past six.
  const sleeps = entries.flatMap((entry) => {
    if (entry.kind !== "SLEEP") return [];
    const night = sleepNightBegins(entry, now)?.getTime();
    return night !== undefined && night >= noon && night < nextNoon ? [{ entry, night }] : [];
  });
  if (sleeps.length === 0) return { day, bed: null, wake: null };
  const start = dayBounds(day).start.getTime();
  const morning = dayBounds(shiftDay(day, 1)).start.getTime();
  const bed = Math.min(...sleeps.map(({ night }) => night));
  const running = sleeps.some(({ entry }) => entry.endedAt === null);
  const wake = running ? null : Math.max(...sleeps.map(({ entry }) => endOf(entry, now).getTime()));
  return {
    day,
    bed: (bed - start) / 3_600_000,
    wake: wake === null ? null : (wake - morning) / 3_600_000,
  };
}

/**
 * One point per day of the trend: that evening's bedtime and that morning's waking (the
 * end of the night before), each beside its median over the `TREND_NIGHTS` up to and
 * including it — nights with nothing logged left out, and null where none had any.
 */
export type SleepTimesPoint = {
  day: string;
  bed: number | null;
  wake: number | null;
  bedMedian: number | null;
  wakeMedian: number | null;
};

export function sleepTimesTrend(entries: readonly BabyEntry[], days: readonly string[], now: Date): SleepTimesPoint[] {
  if (days.length === 0) return [];
  const first = shiftDay(days[0]!, -TREND_NIGHTS);
  const nights = new Map<string, Night>();
  for (let day = first; day <= days.at(-1)!; day = shiftDay(day, 1)) nights.set(day, nightOf(entries, day, now));
  const window = (day: string, pick: (night: Night) => number | null) => {
    const values = Array.from({ length: TREND_NIGHTS }, (_, index) => pick(nights.get(shiftDay(day, -index))!)).filter(
      (value): value is number => value !== null,
    );
    return values.length ? median(values) : null;
  };
  const wakeOf = (night: Night) => night.wake;
  return days.map((day) => ({
    day,
    bed: nights.get(day)!.bed,
    wake: nights.get(shiftDay(day, -1))!.wake,
    bedMedian: window(day, (night) => night.bed),
    // The morning of a day ends the night before it.
    wakeMedian: window(shiftDay(day, -1), wakeOf),
  }));
}

/** Hours from a midnight as a clock time, "19:45" — past 24 wraps to the next day's. */
export function clockOf(hours: number): string {
  const minutes = Math.round(hours * 60);
  const wrapped = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
}

/**
 * One point per day of the day-totals trend: the day's hours awake, napping and asleep at
 * night, and its breastfeeds, each beside its median over the `TREND_NIGHTS` days up to
 * and including it. Only a day that is over counts — today's hours so far would read as a
 * short day — and so does a day with nothing logged, left out rather than counted as zero.
 */
export type DayTrendValues = { awake: number; nap: number; night: number; breastFeeds: number };
export type DayTrendPoint = {
  day: string;
  value: DayTrendValues | null;
  median: DayTrendValues | null;
};

export function dayTotalsTrend(entries: readonly BabyEntry[], days: readonly string[], now: Date): DayTrendPoint[] {
  if (days.length === 0) return [];
  const totals = new Map<string, DayTrendValues | null>();
  for (let day = shiftDay(days[0]!, -TREND_NIGHTS + 1); day <= days.at(-1)!; day = shiftDay(day, 1)) {
    const row = chartDay(entries, day, now);
    const over = dayBounds(day).end <= now;
    const logged = row.sleep.length + row.feedCount + row.diaperCount > 0;
    totals.set(
      day,
      over && logged
        ? {
            awake: row.awakeHours,
            nap: row.napHours,
            night: row.nightHours,
            breastFeeds: row.feeds.filter((feed) => feed.method === "BREAST").length,
          }
        : null,
    );
  }
  return days.map((day) => {
    const window = Array.from({ length: TREND_NIGHTS }, (_, index) => totals.get(shiftDay(day, -index)) ?? null).filter(
      (value): value is DayTrendValues => value !== null,
    );
    const middle = (pick: (value: DayTrendValues) => number) => median(window.map(pick));
    return {
      day,
      value: totals.get(day) ?? null,
      median: window.length
        ? { awake: middle((v) => v.awake), nap: middle((v) => v.nap), night: middle((v) => v.night), breastFeeds: middle((v) => v.breastFeeds) }
        : null,
    };
  });
}

export type TrendDirection = "up" | "down" | "flat";

/**
 * Which way a running median is heading: its latest value against the one `TREND_NIGHTS`
 * days before (or the earliest there is, in a shorter run), flat while the change is
 * under `threshold` — a quarter of an hour of sleep or a few minutes of bedtime is noise,
 * not a trend. Null with fewer than two values to compare.
 */
export function trendDirection(medians: readonly (number | null)[], threshold: number): TrendDirection | null {
  const lastIndex = medians.findLastIndex((value) => value !== null);
  if (lastIndex < 0) return null;
  const values = medians.slice(0, lastIndex).map((value, index) => ({ value, index }));
  const known = values.filter((point): point is { value: number; index: number } => point.value !== null);
  // The latest at least a window back, else the earliest there is.
  const before = (known.findLast((point) => point.index <= lastIndex - TREND_NIGHTS) ?? known[0])?.value ?? null;
  if (before === null) return null;
  const change = medians[lastIndex]! - before;
  return Math.abs(change) < threshold ? "flat" : change > 0 ? "up" : "down";
}
