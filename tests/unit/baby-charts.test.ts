import { describe, expect, it } from "vitest";
import { chartDay, clockOf, dayTotalsTrend, nightOf, trendDirection, periodDays, readPeriod, sleepTimesTrend, summarise } from "@/lib/baby-charts";
import type { BabyEntry } from "@/lib/baby";

// Copenhagen is UTC+1 in November.
let n = 0;
const entry = (kind: BabyEntry["kind"], startedAt: string, endedAt: string | null, details: unknown = {}): BabyEntry => ({
  id: `e${++n}`,
  kind,
  startedAt: new Date(startedAt),
  endedAt: endedAt ? new Date(endedAt) : null,
  details,
});
const now = new Date("2026-11-24T14:00:00Z");

describe("the period", () => {
  it("is a week unless it says otherwise", () => {
    expect(readPeriod("month")).toBe("month");
    expect(readPeriod("year")).toBe("week");
    expect(readPeriod(undefined)).toBe("week");
  });

  it("ends on the day it is anchored to, oldest first", () => {
    expect(periodDays("2026-11-24", "day")).toEqual(["2026-11-24"]);
    expect(periodDays("2026-11-24", "week")).toEqual([
      "2026-11-18", "2026-11-19", "2026-11-20", "2026-11-21", "2026-11-22", "2026-11-23", "2026-11-24",
    ]);
    expect(periodDays("2026-03-31", "month")).toHaveLength(30);
  });
});

describe("a nap that runs into the night", () => {
  // 18:15 → 23:00: a quarter hour of nap, then night from half past six.
  const evening = entry("SLEEP", "2026-11-24T17:15:00Z", "2026-11-24T22:00:00Z");

  it("is drawn and counted as the nap, then the night", () => {
    const later = new Date("2026-11-25T12:00:00Z");
    const row = chartDay([evening], "2026-11-24", later);
    expect(row.sleep).toEqual([
      { from: 18.25, to: 18.5, night: false },
      { from: 18.5, to: 23, night: true },
    ]);
    expect(row.napHours).toBe(0.25);
    expect(row.nightHours).toBe(4.5);
  });

  it("goes to bed for the night at half past six", () => {
    expect(nightOf([evening], "2026-11-24", new Date("2026-11-25T12:00:00Z"))).toMatchObject({ bed: 18.5, wake: 23 - 24 });
  });
});

describe("a day's row", () => {
  const night = entry("SLEEP", "2026-11-23T19:00:00Z", "2026-11-24T05:00:00Z"); // 20:00 → 06:00
  const nap = entry("SLEEP", "2026-11-24T11:00:00Z", "2026-11-24T12:30:00Z"); // 12:00 → 13:30
  const lateFeed = entry("FEED", "2026-11-23T22:50:00Z", "2026-11-23T23:20:00Z", { method: "BREAST", left: 1800 }); // 23:50 → 00:20
  const bottle = entry("FEED", "2026-11-24T09:00:00Z", null, { method: "BOTTLE", milk: "FORMULA", ml: 120 });
  const solid = entry("FEED", "2026-11-24T10:00:00Z", null, { method: "SOLID", food: "Grød" });
  const diaper = entry("DIAPER", "2026-11-24T07:00:00Z", null, { wet: true, dirty: true });
  const all = [night, nap, lateFeed, bottle, solid, diaper];

  it("counts a night on each day it covers, and naps apart from nights", () => {
    const yesterday = chartDay(all, "2026-11-23", now);
    const today = chartDay(all, "2026-11-24", now);
    expect(yesterday.nightHours).toBe(4);
    expect(today.nightHours).toBe(6);
    expect(today.napHours).toBe(1.5);
    expect(today.sleep).toEqual([
      { from: 0, to: 6, night: true },
      { from: 12, to: 13.5, night: false },
    ]);
  });

  it("puts a feed on the day it began, and adds up the bottles", () => {
    expect(chartDay(all, "2026-11-23", now).feedCount).toBe(1);
    const today = chartDay(all, "2026-11-24", now);
    expect(today.feeds).toEqual([
      { at: 10, method: "BOTTLE" },
      { at: 11, method: "SOLID" },
    ]);
    expect(today.ml).toBe(120);
    expect(today).toMatchObject({ diaperCount: 1, dirtyCount: 1, diapers: [{ at: 8 }] });
  });

  it("takes the median only over days with something logged", () => {
    const summary = summarise(all, periodDays("2026-11-24", "week"), now);
    expect(summary.days).toHaveLength(7);
    expect(summary.typical.nightHours).toBe(5);
    expect(summary.typical.feedCount).toBe(1.5);
    expect(summary.maxSleep).toBe(7.5);
  });
});

describe("awake time and the median day", () => {
  const day = (d: string, nightTo: string, napFrom: string, napTo: string, feedAt: string): BabyEntry[] => [
    entry("SLEEP", `${d}T00:00:00Z`, `${d}T${nightTo}:00Z`),
    entry("SLEEP", `${d}T${napFrom}:00Z`, `${d}T${napTo}:00Z`),
    entry("FEED", `${d}T${feedAt}:00Z`, null, { method: "BOTTLE", milk: "FORMULA", ml: 100 }),
  ];
  // Copenhagen midnight is 23:00Z the day before, so each night here starts at 01:00 local.
  const all = [
    ...day("2026-11-20", "05:00", "10:00", "11:00", "06:00"),
    ...day("2026-11-21", "05:30", "10:30", "11:30", "06:30"),
    ...day("2026-11-22", "06:00", "13:00", "14:00", "07:00"),
  ];

  it("makes a logged day 24 hours, and today only up to now", () => {
    const row = chartDay(all, "2026-11-20", now);
    expect(row.nightHours + row.napHours + row.awakeHours).toBe(24);
    expect(chartDay(all, "2026-11-19", now).awakeHours).toBe(0);
    const today = chartDay([entry("DIAPER", "2026-11-24T07:00:00Z", null, { wet: true })], "2026-11-24", now);
    expect(today.awakeHours).toBe(15); // 00:00 → 15:00 local
  });

  it("is asleep where most days were, and takes each figure's median", () => {
    const summary = summarise(all, periodDays("2026-11-24", "week"), now);
    const median = summary.median!;
    expect(median.napHours).toBe(1);
    expect(median.feedCount).toBe(1);
    expect(median.feeds).toEqual([{ at: 7.5, method: "BOTTLE" }]);
    // Asleep 01:00–06:30 on two of three days; the nap at 11:30–12:00 local on two of three.
    expect(median.sleep.map(({ from, to }) => [from, to])).toEqual([
      [1, 6.5],
      [11.5, 12],
    ]);
  });

  it("is left out for a single day", () => {
    expect(summarise(all, ["2026-11-20"], now).median).toBeNull();
  });
});

describe("bedtime and waking", () => {
  // Copenhagen is UTC+1: 18:30Z is 19:30 there.
  const nights = [
    entry("SLEEP", "2026-11-20T18:30:00Z", "2026-11-21T05:00:00Z"), // 19:30 → 06:00
    entry("SLEEP", "2026-11-21T19:00:00Z", "2026-11-22T01:00:00Z"), // 20:00 → 02:00, woke
    entry("SLEEP", "2026-11-22T01:30:00Z", "2026-11-22T06:00:00Z"), // 02:30 → 07:00, same night
    entry("SLEEP", "2026-11-22T23:30:00Z", "2026-11-23T05:30:00Z"), // 00:30 → 06:30
    entry("SLEEP", "2026-11-23T11:00:00Z", "2026-11-23T12:00:00Z"), // a nap, not a night
    entry("SLEEP", "2026-11-23T18:45:00Z", null), // 19:45, still asleep
  ];
  const later = new Date("2026-11-23T22:00:00Z");

  it("is one night from its first sleep to its last, however many it was logged as", () => {
    expect(nightOf(nights, "2026-11-21", later)).toEqual({ day: "2026-11-21", bed: 20, wake: 7 });
  });

  it("counts a bedtime after midnight past 24, and has no waking while asleep", () => {
    expect(nightOf(nights, "2026-11-22", later)).toMatchObject({ bed: 24.5, wake: 6.5 });
    expect(nightOf(nights, "2026-11-23", later)).toMatchObject({ bed: 19.75, wake: null });
    expect(nightOf(nights, "2026-11-19", later)).toMatchObject({ bed: null, wake: null });
  });

  it("puts the evening's bedtime and the morning's waking on each day, with their medians", () => {
    const trend = sleepTimesTrend(nights, ["2026-11-22", "2026-11-23"], later);
    expect(trend[0]).toEqual({ day: "2026-11-22", bed: 24.5, wake: 7, bedMedian: 20, wakeMedian: 6.5 });
    expect(trend[1]).toMatchObject({ bed: 19.75, wake: 6.5, bedMedian: 19.875, wakeMedian: 6.5 });
  });

  it("writes a clock time, wrapping past midnight", () => {
    expect(clockOf(19.75)).toBe("19:45");
    expect(clockOf(24.5)).toBe("00:30");
    expect(clockOf(6)).toBe("06:00");
  });
});

describe("the day totals trend", () => {
  const log = [
    entry("SLEEP", "2026-11-21T19:00:00Z", "2026-11-22T05:00:00Z"), // 20:00 → 06:00
    entry("SLEEP", "2026-11-22T11:00:00Z", "2026-11-22T13:00:00Z"), // a two-hour nap
    entry("FEED", "2026-11-22T08:00:00Z", "2026-11-22T08:20:00Z", { method: "BREAST", left: 1200 }),
    entry("FEED", "2026-11-22T15:00:00Z", "2026-11-22T15:20:00Z", { method: "BREAST", right: 1200 }),
    entry("FEED", "2026-11-22T17:00:00Z", null, { method: "BOTTLE", milk: "FORMULA", ml: 90 }),
    entry("SLEEP", "2026-11-22T19:00:00Z", "2026-11-23T06:00:00Z"), // 20:00 → 07:00
    entry("FEED", "2026-11-24T08:00:00Z", "2026-11-24T08:20:00Z", { method: "BREAST", left: 1200 }),
  ];

  it("gives each day that is over its hours and breastfeeds, and their medians over the window", () => {
    const trend = dayTotalsTrend(log, ["2026-11-22", "2026-11-23", "2026-11-24"], now);
    // 00-06 of one night and 20-24 of the next.
    expect(trend[0]!.value).toEqual({ awake: 12, nap: 2, night: 10, breastFeeds: 2 });
    expect(trend[1]!.value).toEqual({ awake: 17, nap: 0, night: 7, breastFeeds: 0 });
    // The 21st counts too: its evening holds the first night's 20-24.
    expect(trend[1]!.median).toEqual({ awake: 17, nap: 0, night: 7, breastFeeds: 0 });
  });

  it("leaves today out, since its hours are not all in", () => {
    const trend = dayTotalsTrend(log, ["2026-11-24"], now);
    expect(trend[0]!.value).toBeNull();
    expect(trend[0]!.median).toEqual({ awake: 17, nap: 0, night: 7, breastFeeds: 0 });
  });
});

describe("which way a trend is heading", () => {
  it("compares the latest median with the one a window before it", () => {
    const rising = [10, 10, 10, 10, 10, 10, 10, 11, 12];
    expect(trendDirection(rising, 0.25)).toBe("up"); // 12 against index 1's 10
    expect(trendDirection([3, 3, 3, 3, 3, 3, 3, 2], 0.25)).toBe("down");
  });

  it("is level while the change is under the threshold", () => {
    expect(trendDirection([19.5, 19.6, 19.55], 10 / 60)).toBe("flat");
  });

  it("uses the earliest value in a run shorter than the window, skipping gaps", () => {
    expect(trendDirection([null, 4, null, 6], 0.5)).toBe("up");
  });

  it("has nothing to say with fewer than two values", () => {
    expect(trendDirection([null, 5, null], 0.5)).toBeNull();
    expect(trendDirection([null, null], 0.5)).toBeNull();
  });
});
