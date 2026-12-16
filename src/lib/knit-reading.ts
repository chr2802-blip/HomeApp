/**
 * A knitting pattern read into steps (`KnitPattern.reading`), and how one step reads for
 * the size being knitted.
 *
 * A pattern written for five sizes says "tag ind 6 (7) 7 (8) 9 gange" — every number is
 * five numbers. The reading keeps a step's text once, with a slot (`{0}`, `{1}` …) where
 * each such number stands, and the numbers beside it, one per size. So a step is drawn
 * for the chosen size by filling its slots, and its "how many times" is a number a
 * counter can count to, rather than a sentence for a person to pick the right word out of.
 *
 * Plain data, no model and no database: the page, the counter and the reader's answer
 * all go through here, so a reading is held to one shape wherever it is read.
 */

/** A step's numbers: one list per slot, a value per size — or one value for every size. */
export type KnitStep = {
  /** The pattern's own heading the step sits under ("Bærestykke"), or null. */
  section: string | null;
  /** The instruction, with `{n}` where slot n's value for the size goes. */
  text: string;
  values: string[][];
  /** What to count to, if the step is a number of rows, rounds or repeats. */
  count: { slot: number } | { fixed: number } | null;
  /** What is counted, in the pattern's words ("omgange", "gange"). */
  what: string | null;
};

export type KnitReading = {
  v: 1;
  /** The pattern's sizes in its own order and words; empty for a one-size pattern. */
  sizes: string[];
  steps: KnitStep[];
};

/** A step's or a size's text is a sentence or two, not a page. */
const MAX_TEXT = 1_200;
const MAX_STEPS = 400;
const MAX_SIZES = 16;
/** A count past this is not a number of rows anybody counts by tapping. */
export const MAX_STEP_COUNT = 999;

const SLOT = /\{(\d+)\}/g;

function text(value: unknown, max = MAX_TEXT): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

/** A whole number a counter can count to, or null: "11" is 11, "11-12" and "–" are not. */
export function countValue(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const match = /^\s*(\d{1,4})\s*$/.exec(raw);
  if (!match) return null;
  const value = Number(match[1]);
  return value >= 1 && value <= MAX_STEP_COUNT ? value : null;
}

/**
 * A stored reading, made well-formed — or null when there is none. Anything that does
 * not fit is dropped where it stands rather than throwing the reading away: a slot past
 * the step's values reads as its text, a count pointing nowhere is no count.
 */
export function readKnitReading(stored: unknown): KnitReading | null {
  if (!stored || typeof stored !== "object") return null;
  const raw = stored as { sizes?: unknown; steps?: unknown };
  if (!Array.isArray(raw.steps)) return null;
  const sizes = (Array.isArray(raw.sizes) ? raw.sizes : [])
    .map((size) => text(size, 40))
    .filter((size): size is string => size !== null)
    .slice(0, MAX_SIZES);
  const steps: KnitStep[] = [];
  for (const entry of raw.steps.slice(0, MAX_STEPS)) {
    const step = readStep(entry, sizes.length);
    if (step) steps.push(step);
  }
  return steps.length > 0 ? { v: 1, sizes, steps } : null;
}

function readStep(entry: unknown, sizeCount: number): KnitStep | null {
  if (!entry || typeof entry !== "object") return null;
  const raw = entry as Record<string, unknown>;
  const body = text(raw.text);
  if (!body) return null;
  const values = (Array.isArray(raw.values) ? raw.values : []).map((slot) =>
    (Array.isArray(slot) ? slot : [slot])
      .map((value) => (typeof value === "number" ? String(value) : text(value, 40) ?? ""))
      // One for every size, or the same for all; a list of any other length is kept
      // whole, and drawn whole, rather than guessed at.
      .slice(0, Math.max(1, sizeCount)),
  );
  let count: KnitStep["count"] = null;
  const rawCount = raw.count as { slot?: unknown; fixed?: unknown } | null | undefined;
  if (rawCount && typeof rawCount === "object") {
    if (typeof rawCount.slot === "number" && Number.isInteger(rawCount.slot) && values[rawCount.slot]) {
      count = { slot: rawCount.slot };
    } else if (typeof rawCount.fixed === "number" && countValue(String(rawCount.fixed)) !== null) {
      count = { fixed: rawCount.fixed };
    }
  }
  return { section: text(raw.section, 120), text: body, values, count, what: text(raw.what, 40) };
}

/** A slot's value for one size: its own, the one shared by every size, or null for "not said". */
function valueFor(slot: string[], size: number | null, sizeCount: number): string | null {
  if (slot.length === 1) return slot[0] || null;
  if (size !== null && slot.length === sizeCount) return slot[size] || null;
  return null;
}

/**
 * All of a slot's values the way a Danish pattern writes them, when no size is chosen:
 * every other size in brackets, "6 (7) 7 (8) 9", so the eye can find its own column.
 */
function allValues(slot: string[]): string {
  return slot.map((value, index) => (index % 2 === 1 ? `(${value || "–"})` : value || "–")).join(" ");
}

/**
 * The step as the knitter reads it for `size` (an index into the reading's sizes): each
 * slot filled with that size's number, or — no size chosen yet — with every size's,
 * written the pattern's way.
 */
export function stepText(step: KnitStep, size: number | null, sizeCount: number): string {
  return step.text.replace(SLOT, (whole, index: string) => {
    const slot = step.values[Number(index)];
    if (!slot) return whole;
    if (size === null && slot.length > 1) return allValues(slot);
    return valueFor(slot, size, sizeCount) ?? allValues(slot);
  });
}

/** How many times the step is counted for `size`, or null when it is not a count (or not known yet). */
export function stepCount(step: KnitStep, size: number | null, sizeCount: number): number | null {
  if (!step.count) return null;
  if ("fixed" in step.count) return step.count.fixed;
  const slot = step.values[step.count.slot];
  if (!slot) return null;
  return countValue(valueFor(slot, size, sizeCount));
}

/** A stored index made one the reading has, or null. */
export function clampIndex(index: number | null | undefined, length: number): number | null {
  if (index === null || index === undefined || !Number.isInteger(index) || length === 0) return null;
  return Math.min(Math.max(index, 0), length - 1);
}

/** The steps grouped under their sections, in order, each step keeping its own index. */
export function stepSections(reading: KnitReading): { section: string | null; steps: { index: number; step: KnitStep }[] }[] {
  const groups: { section: string | null; steps: { index: number; step: KnitStep }[] }[] = [];
  reading.steps.forEach((step, index) => {
    const last = groups[groups.length - 1];
    if (last && last.section === step.section) last.steps.push({ index, step });
    else groups.push({ section: step.section, steps: [{ index, step }] });
  });
  return groups;
}
