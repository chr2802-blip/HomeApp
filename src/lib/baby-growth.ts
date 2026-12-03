import type { BabySex } from "@prisma/client";
import { differenceInCalendarDays } from "date-fns";
import { WHO_LMS, WHO_STEP_DAYS, type Lms } from "@/lib/who-growth-data";

/**
 * A baby's growth against the WHO Child Growth Standards: where a weight, a length or a
 * head circumference falls among babies of the same age and sex.
 *
 * Plain data and pure functions, so the panel, the sheet and a unit test read them the
 * same way. Nothing here is stored: a percentile is the curve at the baby's age that day,
 * asked afresh whenever a page draws one (`BabyGrowth`'s doc says why).
 */

export const GROWTH_MEASURES = ["weight", "length", "head"] as const;
export type GrowthMeasure = (typeof GROWTH_MEASURES)[number];

/** How each is stored (whole grams or millimetres) and read (kg or cm). */
export const GROWTH_UNIT = {
  weight: { column: "weightGrams", unit: "kg", per: 1000, decimals: 3 },
  length: { column: "lengthMm", unit: "cm", per: 10, decimals: 1 },
  head: { column: "headMm", unit: "cm", per: 10, decimals: 1 },
} as const satisfies Record<GrowthMeasure, { column: string; unit: string; per: number; decimals: number }>;

/**
 * What a form may say, in the unit it is read in. Wide on purpose — a premature baby or
 * a big five-year-old is still a real measurement — but narrow enough that a weight typed
 * in grams ("11281") is refused rather than drawn off the top of the chart.
 */
export const GROWTH_RANGE = {
  weight: { min: 0.3, max: 40 },
  length: { min: 20, max: 140 },
  head: { min: 15, max: 60 },
} as const satisfies Record<GrowthMeasure, { min: number; max: number }>;

/** The curves drawn behind the baby's own line: the WHO's own five. */
export const WHO_PERCENTILES = [3, 15, 50, 85, 97] as const;

/** The last day the standards cover: five years. */
export const WHO_LAST_DAY = (WHO_LMS.weight.BOY.length - 1) * WHO_STEP_DAYS;

export type GrowthRow = {
  id: string;
  date: string;
  weightGrams: number | null;
  lengthMm: number | null;
  headMm: number | null;
};

/** A day's age in days from the birthday, both `"yyyy-MM-dd"`. */
export function ageInDays(bornOn: string, date: string): number {
  return differenceInCalendarDays(new Date(`${date}T12:00:00Z`), new Date(`${bornOn}T12:00:00Z`));
}

/** L, M and S for a measure at an age, between the kept rows; null outside 0–5 years. */
export function lmsAt(measure: GrowthMeasure, sex: BabySex, days: number): Lms | null {
  if (!Number.isFinite(days) || days < 0 || days > WHO_LAST_DAY) return null;
  const rows = WHO_LMS[measure][sex];
  const at = days / WHO_STEP_DAYS;
  const i = Math.min(Math.floor(at), rows.length - 2);
  const t = at - i;
  const [a, b] = [rows[i], rows[i + 1]];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** The value at a z-score on a curve: the LMS method's inverse. */
export function valueAtZ([l, m, s]: Lms, z: number): number {
  return l === 0 ? m * Math.exp(s * z) : m * Math.pow(1 + l * s * z, 1 / l);
}

/**
 * How many standard deviations a value is from the median. Weight follows the WHO's own
 * rule past ±3 SD, where the skewed tail would otherwise stretch: beyond it, distance is
 * counted in the width of the last SD rather than by the formula. Length and head are
 * near enough symmetrical (L = 1) that the WHO applies no such rule to them.
 */
export function zScore(measure: GrowthMeasure, value: number, lms: Lms): number {
  const [l, m, s] = lms;
  const z = l === 0 ? Math.log(value / m) / s : (Math.pow(value / m, l) - 1) / (l * s);
  if (measure !== "weight" || Math.abs(z) <= 3) return z;
  if (z > 3) {
    const sd3 = valueAtZ(lms, 3);
    return 3 + (value - sd3) / (sd3 - valueAtZ(lms, 2));
  }
  const sd3 = valueAtZ(lms, -3);
  return -3 + (value - sd3) / (valueAtZ(lms, -2) - sd3);
}

/** The standard normal's cumulative share below `z` (Abramowitz & Stegun 7.1.26 via erf). */
export function normalCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erf =
    1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}

/** The z-score below which `p` percent fall — the inverse of `normalCdf`, by bisection. */
export function zForPercentile(p: number): number {
  let lo = -6;
  let hi = 6;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (normalCdf(mid) * 100 < p) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** A stored value in the unit it is read in: grams to kg, millimetres to cm. */
export function readUnit(measure: GrowthMeasure, stored: number): number {
  return stored / GROWTH_UNIT[measure].per;
}

/** What a row holds for a measure, stored units. */
export function storedOf(row: GrowthRow, measure: GrowthMeasure): number | null {
  return row[GROWTH_UNIT[measure].column];
}

/**
 * The percentile a measurement sits at, 0–100, or null where it cannot be told: no sex
 * or birthday, a day before birth or past five years. Rounded to a whole percent, and
 * kept off 0 and 100, which would read as "off the chart" rather than "very small".
 */
export function percentileOf(
  measure: GrowthMeasure,
  sex: BabySex | null,
  bornOn: string | null,
  date: string,
  stored: number,
): number | null {
  if (!sex || !bornOn) return null;
  const lms = lmsAt(measure, sex, ageInDays(bornOn, date));
  if (!lms) return null;
  const p = normalCdf(zScore(measure, readUnit(measure, stored), lms)) * 100;
  return Math.min(99.9, Math.max(0.1, p));
}

/** A percentile as a person reads it: whole, except at the very ends. */
export function percentileText(p: number): string {
  if (p < 1) return "<1";
  if (p > 99) return ">99";
  return String(Math.round(p));
}

/**
 * Reads what a form typed for a measure — "11,281" or "11.281", in kg or cm — into
 * stored units. Empty is null (not measured this time); anything else that is not a
 * number in range is `"bad"`, so the action can say which field rather than drop it.
 */
export function readMeasure(measure: GrowthMeasure, text: string): number | null | "bad" {
  const trimmed = text.trim().replace(",", ".");
  if (trimmed === "") return null;
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return "bad";
  const value = Number(trimmed);
  const range = GROWTH_RANGE[measure];
  if (value < range.min || value > range.max) return "bad";
  return Math.round(value * GROWTH_UNIT[measure].per);
}

/** A stored value written for a form's field, the way the household's language writes a decimal. */
export function measureText(measure: GrowthMeasure, stored: number, decimalComma: boolean): string {
  const text = readUnit(measure, stored).toFixed(GROWTH_UNIT[measure].decimals);
  return decimalComma ? text.replace(".", ",") : text;
}

/** How far along the chart's age axis reaches, in days: past the last point, in whole steps. */
export function chartSpanDays(lastAgeDays: number): number {
  const months = lastAgeDays / 30.4375;
  // Six months while it is small, then the next whole half-year, then the next whole year.
  const span = months < 5 ? 6 : months < 22 ? Math.ceil((months + 1) / 6) * 6 : Math.ceil((months + 2) / 12) * 12;
  return Math.min(WHO_LAST_DAY, Math.round(span * 30.4375));
}

/**
 * The percentile curves for a measure across `0..spanDays`, as points `[days, value]`,
 * one every `step` days — enough for a smooth line at a phone's width.
 */
export function percentileCurves(measure: GrowthMeasure, sex: BabySex, spanDays: number, points = 60) {
  const step = Math.max(1, spanDays / points);
  return WHO_PERCENTILES.map((p) => {
    const z = zForPercentile(p);
    const line: [number, number][] = [];
    for (let d = 0; d <= spanDays + 0.001; d += step) {
      const lms = lmsAt(measure, sex, Math.min(d, WHO_LAST_DAY));
      if (lms) line.push([d, valueAtZ(lms, z)]);
    }
    return { percentile: p, line };
  });
}
