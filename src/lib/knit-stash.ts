/**
 * "What can I knit?": the yarn a pattern calls for held against the yarn kept at home.
 *
 * A pattern's yarn is free text — a name and the pattern's own amount, "6 (7) 7 (8) 9
 * nøgler" or "300 (350) g" — because sizes make it a range. This reads that amount where it
 * can (`readYarnAmount`) and compares it, size by size, with what the stash holds of a
 * matching yarn. Where it cannot compare (no amount, a weight with no skein weight on the
 * band), it says so rather than guessing. Pure and unit-tested; the page draws the answer.
 */

export type AmountUnit = "skeins" | "grams" | "meters";

/** A pattern amount read: its unit and its numbers, one per size in the pattern's order. */
export type YarnAmount = { unit: AmountUnit; values: number[] };

const UNIT_WORDS: [RegExp, AmountUnit][] = [
  [/^(nøgler|nøgle|ngl|skeins?|balls?|stk|fed)\.?$/, "skeins"],
  [/^(g|gr|gram|grams)\.?$/, "grams"],
  [/^(m|meter|metres?|meters?)\.?$/, "meters"],
];

/**
 * The numbers in a pattern's amount and the unit they are in, or null when there is no
 * number or no unit it knows. "6 (7) 7 (8) 9 nøgler" is skeins [6, 7, 7, 8, 9]; "50 g" is
 * grams [50]; a comma is a decimal point, as a Danish pattern writes one.
 */
export function readYarnAmount(raw: string | null | undefined): YarnAmount | null {
  if (!raw) return null;
  const text = raw.toLowerCase();
  const values = [...text.matchAll(/\d+(?:[.,]\d+)?/g)].map((match) => Number(match[0].replace(",", ".")));
  if (values.length === 0) return null;
  const words = text.replace(/[()[\]/,;:–-]/g, " ").split(/\s+/).filter(Boolean);
  for (const word of words) {
    // "300g" is one word: the unit is what follows the number.
    const bare = word.replace(/^\d+(?:[.,]\d+)?/, "");
    for (const [pattern, unit] of UNIT_WORDS) if (bare && pattern.test(bare)) return { unit, values };
  }
  return null;
}

function words(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .split(" ")
    .filter(Boolean);
}

function containsRun(haystack: string[], needle: string[]): boolean {
  if (needle.length === 0 || needle.length > haystack.length) return false;
  for (let start = 0; start + needle.length <= haystack.length; start++) {
    if (needle.every((word, i) => haystack[start + i] === word)) return true;
  }
  return false;
}

/**
 * Whether a yarn kept at home is the yarn a pattern names: one name's whole words appear,
 * in order, inside the other's — "Alpaca 2" is "Isager Alpaca 2", and the other way round.
 * Whole words only, so "Alpaca 2" is never "Alpaca 1".
 */
export function sameYarn(patternName: string, stashName: string): boolean {
  const a = words(patternName);
  const b = words(stashName);
  return containsRun(b, a) || containsRun(a, b);
}

export type StashYarn = {
  id: string;
  name: string;
  color: string | null;
  skeins: number;
  /** A part-used skein's leftover in grams, beside the whole skeins. */
  restGrams?: number | null;
  gramsPerSkein: number | null;
  metersPerSkein: number | null;
};

/** Whether anything is left of a yarn: a whole skein, or a remnant weighed in grams. */
export function hasYarnLeft(yarn: { skeins: number; restGrams?: number | null }): boolean {
  return yarn.skeins > 0 || (yarn.restGrams ?? 0) > 0;
}

/** One colour of one yarn on the shelf, its skeins added up across dye lots. */
export type StashGroup = {
  name: string;
  color: string | null;
  skeins: number;
  /** The remnants' grams, added up. */
  restGrams: number;
  gramsPerSkein: number | null;
  metersPerSkein: number | null;
};

/** The stash's yarn by name and colour, so two bags of the same grey count as one. */
export function groupStash(stash: StashYarn[]): StashGroup[] {
  const groups = new Map<string, StashGroup>();
  for (const yarn of stash) {
    if (!hasYarnLeft(yarn)) continue;
    const rest = yarn.restGrams ?? 0;
    const key = `${words(yarn.name).join(" ")}|${(yarn.color ?? "").trim().toLowerCase()}`;
    const group = groups.get(key);
    if (group) {
      group.skeins += yarn.skeins;
      group.restGrams += rest;
      group.gramsPerSkein ??= yarn.gramsPerSkein;
      group.metersPerSkein ??= yarn.metersPerSkein;
    } else {
      groups.set(key, {
        name: yarn.name,
        color: yarn.color,
        skeins: yarn.skeins,
        restGrams: rest,
        gramsPerSkein: yarn.gramsPerSkein,
        metersPerSkein: yarn.metersPerSkein,
      });
    }
  }
  return [...groups.values()];
}

/**
 * How much of `unit` a group holds, or null where the band does not say enough to tell.
 * A remnant counts as the share of a skein its grams are — so a remnant with no skein
 * weight on the band adds to grams it was weighed in, and to nothing else.
 */
export function groupHolds(group: StashGroup, unit: AmountUnit): number | null {
  const { skeins, restGrams: rest, gramsPerSkein: grams, metersPerSkein: meters } = group;
  if (unit === "skeins") return grams ? skeins + rest / grams : skeins;
  if (unit === "grams") {
    if (grams) return skeins * grams + rest;
    return skeins === 0 ? rest : null;
  }
  if (!meters) return null;
  if (rest === 0) return skeins * meters;
  return grams ? Math.floor(skeins * meters + (rest / grams) * meters) : null;
}

export type PatternYarn = { name: string; amount: string | null };

/** One line of the pattern's yarn, answered. */
export type LineAnswer = {
  name: string;
  amount: string | null;
  /** The colour group it was matched with, or null where the stash has none of it. */
  match: StashGroup | null;
  /** Per size, whether the stash covers it; null where it cannot be compared. */
  covers: boolean[] | null;
  /** What the stash holds, in the amount's unit, where that can be said. */
  holds: number | null;
  unit: AmountUnit | null;
};

export type PatternAnswer = {
  /** "all": every size is covered; "some": a few; "none": not even the smallest; "unknown": cannot tell. */
  verdict: "all" | "some" | "none" | "unknown";
  /** Indices of the sizes the stash covers, smallest first. */
  sizes: number[];
  sizeCount: number;
  lines: LineAnswer[];
};

/** A line's need for one size: its value at that index, or its only value for every size. */
function need(values: number[], size: number): number | undefined {
  return values.length === 1 ? values[0] : values[size];
}

/**
 * The pattern's yarn held against the stash. Each line takes the best colour group of a
 * matching yarn — the one holding most — and a group answers for one line only, so a
 * two-colour pattern needs two colours. A size is covered when every line covers it.
 */
export function answerPattern(yarns: PatternYarn[], stash: StashYarn[], sizeCount?: number): PatternAnswer {
  const groups = groupStash(stash);
  const taken = new Set<StashGroup>();
  const lines: LineAnswer[] = yarns.map((yarn) => {
    const amount = readYarnAmount(yarn.amount);
    const candidates = groups.filter((group) => !taken.has(group) && sameYarn(yarn.name, group.name));
    const score = (group: StashGroup) => (amount ? (groupHolds(group, amount.unit) ?? -1) : (groupHolds(group, "skeins") ?? 0));
    const match = candidates.sort((a, b) => score(b) - score(a))[0] ?? null;
    if (match) taken.add(match);
    const holds = match && amount ? groupHolds(match, amount.unit) : null;
    return { name: yarn.name, amount: yarn.amount, match, covers: null, holds, unit: amount?.unit ?? null };
  });

  const counts = yarns.map((yarn) => readYarnAmount(yarn.amount)?.values.length ?? 1);
  const sizes = sizeCount && sizeCount > 0 ? sizeCount : Math.max(1, ...counts);

  let unknown = false;
  for (const [index, line] of lines.entries()) {
    const amount = readYarnAmount(yarns[index].amount);
    if (!line.match) {
      line.covers = Array.from({ length: sizes }, () => false);
    } else if (!amount || line.holds === null) {
      unknown = true;
    } else {
      line.covers = Array.from({ length: sizes }, (_, size) => {
        const wanted = need(amount.values, size);
        return wanted !== undefined && (line.holds as number) >= wanted;
      });
    }
  }

  const covered = Array.from({ length: sizes }, (_, size) => size).filter((size) =>
    lines.every((line) => line.covers === null || line.covers[size]),
  );
  const anyMissing = lines.some((line) => line.covers && !line.covers.some(Boolean));
  let verdict: PatternAnswer["verdict"];
  if (anyMissing || covered.length === 0) verdict = "none";
  else if (unknown) verdict = "unknown";
  else verdict = covered.length === sizes ? "all" : "some";
  return { verdict, sizes: verdict === "none" ? [] : covered, sizeCount: sizes, lines };
}

/** Best answers first: everything, then some sizes, then cannot tell, then nothing. */
export function rankAnswers<T extends { answer: PatternAnswer }>(answers: T[]): T[] {
  const order = { all: 0, some: 1, unknown: 2, none: 3 } as const;
  return [...answers].sort(
    (a, b) => order[a.answer.verdict] - order[b.answer.verdict] || b.answer.sizes.length - a.answer.sizes.length,
  );
}
