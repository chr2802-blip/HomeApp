import { describe, expect, it } from "vitest";
import {
  clipToDay,
  diapersOn,
  entriesOn,
  isNightSleep,
  nightBeginsAt,
  splitAtNight,
  lastBreastSide,
  lastFeed,
  readBabyDetails,
  resumableFeed,
  resumableSleep,
  sideSeconds,
  sleepState,
  pauseSleepDetails,
  sleptMs,
  solidSuggestions,
  switchBreastSide,
  type BabyEntry,
  type BreastDetails,
} from "@/lib/baby";

// Copenhagen is UTC+1 in November: 22:00 there is 21:00Z.
const at = (iso: string) => new Date(iso);
let n = 0;
const entry = (kind: BabyEntry["kind"], startedAt: string, endedAt: string | null, details: unknown = {}): BabyEntry => ({
  id: `e${++n}`,
  kind,
  startedAt: at(startedAt),
  endedAt: endedAt ? at(endedAt) : null,
  details,
});

describe("readBabyDetails", () => {
  it("makes anything stored well-formed rather than throwing", () => {
    expect(readBabyDetails("SLEEP", null)).toEqual({ kind: "SLEEP", details: { night: null, awake: 0, pausedAt: null } });
    expect(readBabyDetails("DIAPER", { wet: "yes" })).toEqual({ kind: "DIAPER", details: { wet: false, dirty: false } });
    expect(readBabyDetails("FEED", { method: "BREAST", left: -3 }).details).toMatchObject({ left: 0, right: 0, running: null });
  });

  it("reads a feed with no known method as a bottle of unknown size", () => {
    expect(readBabyDetails("FEED", { method: "SPOON" }).details).toEqual({ method: "BOTTLE", milk: "FORMULA", ml: null });
    expect(readBabyDetails("FEED", { method: "BOTTLE", milk: "BREAST_MILK", ml: 120 }).details).toEqual({
      method: "BOTTLE",
      milk: "BREAST_MILK",
      ml: 120,
    });
  });
});

describe("isNightSleep", () => {
  it("decides from when the sleep started, on the household's clock", () => {
    expect(isNightSleep(at("2026-11-23T19:30:00Z"), null)).toBe(true); // 20:30
    expect(isNightSleep(at("2026-11-24T04:00:00Z"), null)).toBe(true); // 05:00
    expect(isNightSleep(at("2026-11-24T06:00:00Z"), null)).toBe(false); // 07:00
    expect(isNightSleep(at("2026-11-24T12:00:00Z"), null)).toBe(false); // 13:00
    expect(isNightSleep(at("2026-11-24T17:29:00Z"), null)).toBe(false); // 18:29
    expect(isNightSleep(at("2026-11-24T17:30:00Z"), null)).toBe(true); // 18:30
  });

  it("lets somebody's choice win", () => {
    expect(isNightSleep(at("2026-11-24T12:00:00Z"), true)).toBe(true);
    expect(isNightSleep(at("2026-11-23T21:00:00Z"), false)).toBe(false);
  });
});

describe("nightBeginsAt", () => {
  it("turns a nap still asleep at half past six into the night from there", () => {
    // 18:15 to 23:00: a quarter hour of nap, the rest night.
    expect(nightBeginsAt(at("2026-11-24T17:15:00Z"), at("2026-11-24T22:00:00Z"), null)).toEqual(at("2026-11-24T17:30:00Z"));
  });

  it("leaves a nap that ended before half past six a nap, and a night all night", () => {
    expect(nightBeginsAt(at("2026-11-24T12:00:00Z"), at("2026-11-24T17:29:00Z"), null)).toBeNull();
    expect(nightBeginsAt(at("2026-11-24T19:00:00Z"), at("2026-11-25T07:00:00Z"), null)).toEqual(at("2026-11-24T19:00:00Z"));
  });

  it("splits only the evening: a lie-in past seven stays night", () => {
    expect(nightBeginsAt(at("2026-11-25T04:00:00Z"), at("2026-11-25T07:30:00Z"), null)).toEqual(at("2026-11-25T04:00:00Z"));
  });

  it("lets somebody's choice decide the whole sleep", () => {
    expect(nightBeginsAt(at("2026-11-24T17:15:00Z"), at("2026-11-24T22:00:00Z"), false)).toBeNull();
    expect(nightBeginsAt(at("2026-11-24T12:00:00Z"), at("2026-11-24T13:00:00Z"), true)).toEqual(at("2026-11-24T12:00:00Z"));
  });
});

describe("splitAtNight", () => {
  it("cuts a stretch into the nap and the night", () => {
    expect(splitAtNight({ from: 18.25, to: 23 }, 18.5)).toEqual([
      { from: 18.25, to: 18.5, night: false },
      { from: 18.5, to: 23, night: true },
    ]);
    expect(splitAtNight({ from: 12, to: 14 }, null)).toEqual([{ from: 12, to: 14, night: false }]);
    expect(splitAtNight({ from: 0, to: 6 }, -5.5)).toEqual([{ from: 0, to: 6, night: true }]);
  });
});

describe("a breast feed's timer", () => {
  const start: BreastDetails = { method: "BREAST", left: 0, right: 0, running: null, runningSince: null, lastSide: null };

  it("counts a running side from when it started, whatever the app did meanwhile", () => {
    const running = switchBreastSide(start, "LEFT", at("2026-11-24T10:00:00Z"));
    expect(sideSeconds(running, "LEFT", at("2026-11-24T10:12:00Z"))).toBe(720);
    expect(sideSeconds(running, "RIGHT", at("2026-11-24T10:12:00Z"))).toBe(0);
  });

  it("banks a side when switching, so no second is lost or counted twice", () => {
    let details = switchBreastSide(start, "LEFT", at("2026-11-24T10:00:00Z"));
    details = switchBreastSide(details, "RIGHT", at("2026-11-24T10:10:00Z"));
    details = switchBreastSide(details, "LEFT", at("2026-11-24T10:15:00Z"));
    details = switchBreastSide(details, null, at("2026-11-24T10:17:00Z"));
    expect(details).toMatchObject({ left: 720, right: 300, running: null, runningSince: null, lastSide: "LEFT" });
  });

  it("knows the side the last feed ended on", () => {
    const feeds = [
      entry("FEED", "2026-11-24T06:00:00Z", "2026-11-24T06:20:00Z", { ...start, lastSide: "LEFT" }),
      entry("FEED", "2026-11-24T09:00:00Z", "2026-11-24T09:20:00Z", { ...start, lastSide: "RIGHT" }),
      entry("FEED", "2026-11-24T10:00:00Z", null, { method: "BOTTLE", milk: "FORMULA", ml: 90 }),
    ];
    expect(lastBreastSide(feeds)).toBe("RIGHT");
    expect(lastBreastSide([])).toBeNull();
  });
});

describe("clipToDay", () => {
  const now = at("2026-11-24T14:00:00Z");

  it("splits a sleep across midnight between the two days", () => {
    const night = entry("SLEEP", "2026-11-23T21:00:00Z", "2026-11-24T05:00:00Z"); // 22:00 → 06:00
    expect(clipToDay(night, "2026-11-23", now)).toEqual({ from: 22, to: 24 });
    expect(clipToDay(night, "2026-11-24", now)).toEqual({ from: 0, to: 6 });
    expect(clipToDay(night, "2026-11-25", now)).toBeNull();
  });

  it("cuts a running sleep at now", () => {
    const nap = entry("SLEEP", "2026-11-24T12:30:00Z", null); // 13:30, still asleep at 15:00
    expect(clipToDay(nap, "2026-11-24", now)).toEqual({ from: 13.5, to: 15 });
  });

  it("puts a moment at its own hour", () => {
    expect(clipToDay(entry("DIAPER", "2026-11-24T08:15:00Z", null), "2026-11-24", now)).toEqual({ from: 9.25, to: 9.25 });
  });

  it("orders a day newest first, with a running timer on top", () => {
    const sleep = entry("SLEEP", "2026-11-24T12:00:00Z", null);
    const diaper = entry("DIAPER", "2026-11-24T13:00:00Z", null);
    const old = entry("DIAPER", "2026-11-24T07:00:00Z", null);
    expect(entriesOn([old, diaper, sleep], "2026-11-24", now).map((e) => e.id)).toEqual([sleep.id, diaper.id, old.id]);
  });
});

describe("the numbers at the top", () => {
  const now = at("2026-11-24T14:00:00Z");

  it("says asleep since a running sleep began, even past a later nappy", () => {
    const entries = [entry("SLEEP", "2026-11-24T12:00:00Z", null), entry("DIAPER", "2026-11-24T13:00:00Z", null)];
    expect(sleepState(entries, now)).toEqual({ asleep: true, since: at("2026-11-24T12:00:00Z"), sleptMs: 2 * 3_600_000, pausedAt: null });
  });

  it("stands a paused sleep's clock still, and banks the pause when it carries on", () => {
    const paused = entry("SLEEP", "2026-11-24T12:00:00Z", null, { night: null, awake: 0, pausedAt: "2026-11-24T13:00:00.000Z" });
    expect(sleepState([paused], now)).toEqual({
      asleep: true,
      since: at("2026-11-24T12:00:00Z"),
      sleptMs: 3_600_000,
      pausedAt: at("2026-11-24T13:00:00Z"),
    });
    const details = readBabyDetails("SLEEP", paused.details).details;
    const carried = pauseSleepDetails(details, false, at("2026-11-24T13:20:00Z"));
    expect(carried).toEqual({ night: null, awake: 20 * 60, pausedAt: null });
    expect(pauseSleepDetails(carried, true, now)).toEqual({ ...carried, pausedAt: now.toISOString() });
  });

  it("says awake since the last sleep ended", () => {
    const entries = [
      entry("SLEEP", "2026-11-24T08:00:00Z", "2026-11-24T09:00:00Z"),
      entry("SLEEP", "2026-11-24T10:00:00Z", "2026-11-24T11:30:00Z"),
    ];
    expect(sleepState(entries, now)).toEqual({ asleep: false, since: at("2026-11-24T11:30:00Z") });
    expect(sleepState([], now)).toBeNull();
  });

  it("finds the last feed and counts the day's nappies", () => {
    const entries = [
      entry("FEED", "2026-11-24T09:00:00Z", null, { method: "BOTTLE" }),
      entry("FEED", "2026-11-24T12:10:00Z", null, { method: "SOLID", food: "Grød" }),
      entry("DIAPER", "2026-11-23T22:59:00Z", null), // 23:59 the day before
      entry("DIAPER", "2026-11-23T23:00:00Z", null), // 00:00
      entry("DIAPER", "2026-11-24T13:00:00Z", null),
    ];
    expect(lastFeed(entries, now)).toEqual({ method: "SOLID", running: false, at: at("2026-11-24T12:10:00Z") });
    expect(diapersOn(entries, "2026-11-24")).toBe(2);
  });
});

describe("lastFeed", () => {
  const now = at("2026-11-24T14:00:00Z");
  const breast = { method: "BREAST", left: 600, right: 600 };

  it("counts a breast feed from when it ended, and a bottle from when it was given", () => {
    const feeds = [
      entry("FEED", "2026-11-24T12:00:00Z", "2026-11-24T12:40:00Z", breast),
      entry("FEED", "2026-11-24T12:20:00Z", null, { method: "BOTTLE" }),
    ];
    expect(lastFeed(feeds, now)).toEqual({ method: "BREAST", running: false, at: at("2026-11-24T12:40:00Z") });
    expect(lastFeed([feeds[1]!], now)).toEqual({ method: "BOTTLE", running: false, at: at("2026-11-24T12:20:00Z") });
  });

  it("is the breast feed still running, whatever came after it", () => {
    const feeds = [
      entry("FEED", "2026-11-24T13:30:00Z", null, breast),
      entry("FEED", "2026-11-24T13:45:00Z", null, { method: "BOTTLE" }),
    ];
    expect(lastFeed(feeds, now)).toEqual({ method: "BREAST", running: true, at: at("2026-11-24T13:30:00Z") });
    expect(lastFeed([], now)).toBeNull();
  });
});

describe("solidSuggestions", () => {
  it("offers what has been given, most often first, spelled as last written", () => {
    const solid = (startedAt: string, food: string) => entry("FEED", startedAt, null, { method: "SOLID", food });
    const entries = [
      solid("2026-11-20T09:00:00Z", "banan"),
      solid("2026-11-21T09:00:00Z", "Grød"),
      solid("2026-11-22T09:00:00Z", "grød"),
      solid("2026-11-23T09:00:00Z", " "),
    ];
    expect(solidSuggestions(entries)).toEqual(["grød", "banan"]);
  });
});

describe("carrying a timer on", () => {
  const now = at("2026-11-24T14:00:00Z");
  const breast = { method: "BREAST", left: 540, right: 360, lastSide: "RIGHT" };

  it("offers the newest feed or sleep stopped within 30 minutes, and nothing older", () => {
    const feed = entry("FEED", "2026-11-24T13:20:00Z", "2026-11-24T13:35:00Z", breast);
    expect(resumableFeed([entry("FEED", "2026-11-24T10:00:00Z", "2026-11-24T10:20:00Z", breast), feed], now)).toBe(feed);
    expect(resumableFeed([entry("FEED", "2026-11-24T13:00:00Z", "2026-11-24T13:29:00Z", breast)], now)).toBeNull();
    const sleep = entry("SLEEP", "2026-11-24T12:00:00Z", "2026-11-24T13:50:00Z");
    expect(resumableSleep([sleep], now)).toBe(sleep);
  });

  it("offers nothing while one is running, and never a bottle", () => {
    expect(resumableSleep([entry("SLEEP", "2026-11-24T12:00:00Z", "2026-11-24T13:50:00Z"), entry("SLEEP", "2026-11-24T13:55:00Z", null)], now)).toBeNull();
    expect(resumableFeed([entry("FEED", "2026-11-24T13:50:00Z", "2026-11-24T13:55:00Z", { method: "BOTTLE" })], now)).toBeNull();
  });

  it("counts a sleep as its span less the time awake inside it", () => {
    const sleep = entry("SLEEP", "2026-11-24T12:00:00Z", "2026-11-24T13:30:00Z", { awake: 600 });
    expect(sleptMs(sleep, now)).toBe(80 * 60_000);
    expect(sleptMs(entry("SLEEP", "2026-11-24T13:00:00Z", null, { awake: 300 }), now)).toBe(55 * 60_000);
  });
});
