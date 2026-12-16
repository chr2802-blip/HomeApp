import type { HomeLanguage, NeedleKind } from "@prisma/client";
import { calendarDaysBetween, dayStartInstant, readInZone } from "./time";
import { sayIn } from "./copy/say";
import { KNIT, NEEDLE_KIND } from "./copy/knitting";
import { DATE } from "./copy/dates";

/** Where a project is, read from its two days and stored nowhere else. */
export type ProjectStatus = "PLANNED" | "ACTIVE" | "FINISHED";

type Days = { startedOn: string | null; finishedOn: string | null };

/**
 * A project's days may lie ahead — a planned project's start and end are the period its
 * needles are taken — so the status asks them against `today`: finished once its end
 * has come, on the needles once its start has, planned before that or with no start.
 */
export function projectStatus(project: Days, today: string): ProjectStatus {
  // "yyyy-MM-dd" sorts as it reads, so the strings compare as the days do.
  if (project.finishedOn && project.finishedOn <= today) return "FINISHED";
  return project.startedOn && project.startedOn <= today ? "ACTIVE" : "PLANNED";
}

/** The order the projects page draws them in: what is on the needles first. */
export const STATUS_ORDER: readonly ProjectStatus[] = ["ACTIVE", "PLANNED", "FINISHED"];

/** The highest price kept, in øre — past it is a typo, not a skein. */
export const MAX_KNIT_PRICE_ORE = 100_000_000;
export const MAX_SKEINS = 999;
export const MAX_COUNT = 99_999;

/**
 * A price as typed, into øre: "42", "42,50", "42.50", "1.299", "39,95 kr". Blank is
 * null — "not said", not free. Anything else is `undefined`, which the action refuses.
 */
export function readOre(raw: unknown): number | null | undefined {
  const text = String(raw ?? "")
    .trim()
    .replace(/\s+/g, "")
    .replace(/kr\.?$/i, "");
  if (!text) return null;
  // "1.299" in Danish is a thousand and more; "12,50" is twelve and a half.
  const normal = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(text) ? text.replace(/\./g, "").replace(",", ".") : text.replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(normal)) return undefined;
  const ore = Math.round(Number(normal) * 100);
  return ore <= MAX_KNIT_PRICE_ORE ? ore : undefined;
}

/** Øre written back as the form shows it: "42,50" in Danish, "42.50" in English, "42" when whole. */
export function oreForInput(ore: number | null, language: HomeLanguage): string {
  if (ore === null) return "";
  const text = ore % 100 === 0 ? String(ore / 100) : (ore / 100).toFixed(2);
  return language === "DA" ? text.replace(".", ",") : text;
}

/** "1.299,50 kr" in Danish, "1,299.50 kr" in English; øre only where there are any. */
export function formatOre(ore: number, language: HomeLanguage): string {
  const whole = ore % 100 === 0;
  const amount = (ore / 100).toLocaleString(language === "DA" ? "da-DK" : "en-GB", {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${amount} kr`;
}

/** A whole number from `min` to `max` as typed. Blank is null; anything else is undefined. */
export function readWhole(raw: unknown, min: number, max: number): number | null | undefined {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  if (!/^\d+$/.test(text)) return undefined;
  const value = Number(text);
  return value >= min && value <= max ? value : undefined;
}

/** A date input's value, "yyyy-MM-dd", or null for blank. Anything else is undefined. */
export function readKnitDay(raw: unknown): string | null | undefined {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : undefined;
}

type PricedYarn = { skeins: number; pricePerSkein: number | null };

/** What one yarn line cost: skeins × price, or null where the price was not said. */
export function yarnCost(yarn: PricedYarn): number | null {
  return yarn.pricePerSkein === null ? null : yarn.skeins * yarn.pricePerSkein;
}

/**
 * The project's price: every yarn line that has a price, plus every other thing bought for it.
 * `complete` is false when a yarn line has no price, so the page can say the total is
 * only part of the story rather than present it as the whole.
 */
export function projectCost(project: { costs: { amount: number }[]; yarns: PricedYarn[] }) {
  const yarn = project.yarns.reduce((sum, line) => sum + (yarnCost(line) ?? 0), 0);
  const other = project.costs.reduce((sum, cost) => sum + cost.amount, 0);
  return {
    yarn,
    other,
    total: yarn + other,
    complete: project.yarns.every((line) => line.pricePerSkein !== null),
  };
}

type LotYarn = { id: string; name: string; color: string | null; batch: string | null };

const same = (text: string | null) => (text ?? "").trim().toLowerCase();

/**
 * The yarn lines bought in one colour of one yarn but from more than one dye lot — the
 * classic mistake that only shows in the finished work. A line with no lot written is
 * not counted against the others: nobody said it differs.
 */
export function mixedLots(yarns: LotYarn[]): Set<string> {
  const groups = new Map<string, LotYarn[]>();
  for (const yarn of yarns) {
    if (!same(yarn.batch)) continue;
    const key = `${same(yarn.name)}|${same(yarn.color)}`;
    groups.set(key, [...(groups.get(key) ?? []), yarn]);
  }
  const mixed = new Set<string>();
  for (const group of groups.values()) {
    if (new Set(group.map((yarn) => same(yarn.batch))).size > 1) for (const yarn of group) mixed.add(yarn.id);
  }
  return mixed;
}

/** A counter's next value, held between zero and `MAX_COUNT`. */
export function clampCount(count: number): number {
  if (!Number.isFinite(count)) return 0;
  return Math.min(MAX_COUNT, Math.max(0, Math.round(count)));
}

/**
 * How many days a project has been on the needles, counting the day it was started as
 * the first: to the day it was finished, or to `today` while it is still going. Null for
 * a project not started. Days are "yyyy-MM-dd" on the household's clock, so the count is
 * calendar days and never hours over 24.
 */
export function knitDays(project: Days, today: string): number | null {
  const status = projectStatus(project, today);
  if (status === "PLANNED" || !project.startedOn) return null;
  const end = status === "FINISHED" && project.finishedOn ? project.finishedOn : today;
  const days = calendarDaysBetween(dayStartInstant(end), dayStartInstant(project.startedOn)) + 1;
  return Math.max(1, days);
}

/** How far back a press may say it happened — a phone with a wrong clock is not believed further. */
export const MAX_PRESS_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * When a press happened, as the phone says, held to the last `MAX_PRESS_AGE_MS` and never
 * after the server's own now: a phone's clock is trusted for a press sent late, not for
 * one from the future.
 */
export function pressedAt(at: unknown, now: Date = new Date()): Date {
  const ms = typeof at === "number" && Number.isFinite(at) ? at : now.getTime();
  return new Date(Math.min(now.getTime(), Math.max(now.getTime() - MAX_PRESS_AGE_MS, ms)));
}

/**
 * When a counter was last pressed, the way a person asks it: "today 14:32", "yesterday
 * 21:05", or the day itself further back — on the household's clock.
 */
export function pressedLabel(at: Date, now: Date, language: HomeLanguage): string {
  const say = sayIn(language);
  const time = readInZone(at, DATE.time, language);
  const days = calendarDaysBetween(now, at);
  if (days <= 0) return say(KNIT.todayAt, { time });
  if (days === 1) return say(KNIT.yesterdayAt, { time });
  return readInZone(at, DATE.dayTime, language);
}

/** The smallest and largest needle kept, in hundredths of a millimetre. */
export const MIN_NEEDLE = 50;
export const MAX_NEEDLE = 2500;
export const MAX_NEEDLE_LENGTH_CM = 300;

export const NEEDLE_KINDS: readonly NeedleKind[] = ["CIRCULAR", "DPN", "STRAIGHT", "INTERCHANGEABLE"];

export function readNeedleKind(value: unknown): NeedleKind | null {
  return NEEDLE_KINDS.includes(value as NeedleKind) ? (value as NeedleKind) : null;
}

/** A needle size as typed — "4", "3,5", "3.25 mm" — in hundredths of a millimetre. */
export function readNeedleSize(raw: unknown): number | undefined {
  const text = String(raw ?? "")
    .trim()
    .replace(/\s*mm$/i, "")
    .replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return undefined;
  const size = Math.round(Number(text) * 100);
  return size >= MIN_NEEDLE && size <= MAX_NEEDLE ? size : undefined;
}

/** "3,5 mm" in Danish, "3.5 mm" in English. */
export function formatNeedleSize(size: number, language: HomeLanguage): string {
  const text = String(size / 100);
  return `${language === "DA" ? text.replace(".", ",") : text} mm`;
}

/** The period a project holds its needles: its start to its end, or open-ended. Null with no start. */
function period(project: Days): [string, string] | null {
  if (!project.startedOn) return null;
  return [project.startedOn, project.finishedOn ?? "9999-12-31"];
}

export function periodsOverlap(a: Days, b: Days): boolean {
  const one = period(a);
  const two = period(b);
  return !!one && !!two && one[0] <= two[1] && two[0] <= one[1];
}

type Needle = { size: number; kind: NeedleKind; lengthCm: number | null };

/** One needle stands in for another: same size and kind, and the same length where both say one. */
export function sameNeedle(a: Needle, b: Needle): boolean {
  return a.size === b.size && a.kind === b.kind && (a.lengthCm === null || b.lengthCm === null || a.lengthCm === b.lengthCm);
}

type ProjectNeedles = Days & { id: string; name: string; needles: (Needle & { id: string })[] };

/**
 * For every needle, the other projects using the same needle in days that overlap its
 * own project's — the needle cannot be in two pieces of knitting at once. A project
 * with no start has no days yet, so it clashes with nothing until it is given some.
 */
export function needleClashes(projects: ProjectNeedles[]): Map<string, { id: string; name: string }[]> {
  const clashes = new Map<string, { id: string; name: string }[]>();
  for (const project of projects) {
    for (const needle of project.needles) {
      const others = projects.filter(
        (other) =>
          other.id !== project.id &&
          periodsOverlap(project, other) &&
          other.needles.some((theirs) => sameNeedle(needle, theirs)),
      );
      if (others.length > 0) clashes.set(needle.id, others.map(({ id, name }) => ({ id, name })));
    }
  }
  return clashes;
}

/** "3,5 mm rundpind, 80 cm" — how a needle is named in a row, a menu and a confirmation. */
export function needleName(needle: Needle, language: HomeLanguage): string {
  const kind = sayIn(language)(NEEDLE_KIND[needle.kind]);
  return `${formatNeedleSize(needle.size, language)} ${kind}${needle.lengthCm ? `, ${needle.lengthCm} cm` : ""}`;
}

/**
 * The sizes needles are sold in, in hundredths of a millimetre — the steps a knitter
 * moves between when their gauge is not the pattern's.
 */
export const NEEDLE_STEPS = [
  150, 175, 200, 225, 250, 275, 300, 325, 350, 375, 400, 450, 500, 550, 600, 650, 700, 800, 900, 1000, 1200, 1500, 2000, 2500,
] as const;

/** The next size a needle is sold in, up (1) or down (-1); the same size at either end. */
export function shiftNeedleSize(size: number, direction: 1 | -1): number {
  if (direction === 1) return NEEDLE_STEPS.find((step) => step > size) ?? size;
  return [...NEEDLE_STEPS].reverse().find((step) => step < size) ?? size;
}
