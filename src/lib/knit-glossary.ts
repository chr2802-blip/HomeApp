import type { HomeLanguage } from "@prisma/client";
import { KNIT_ABBREVIATIONS } from "./copy/knit-abbreviations";

/**
 * Which abbreviations a pattern's steps use, and what each means — so a step reading
 * "2 r sm, ssk" can be pressed word by word at the needles.
 *
 * Three sources, in the order they win: the knitter's own (`KnitAbbreviation` — what
 * *they* call it beats everything), the built-in glossary in the household's language,
 * and last the pattern's own printed list (`KnitReading.abbreviations`), which is in the
 * pattern's language but is the only one that knows a designer's special stitch.
 *
 * Plain data, no JSX: the step text is split here and drawn by `KnitStepText`.
 */

export type GlossEntry = { short: string; meaning: string; source: "own" | "builtin" | "pattern" };

export type GlossSegment = { text: string; entry?: GlossEntry };

type PatternTongue = keyof typeof KNIT_ABBREVIATIONS;

/** Words only one of the two languages writes, to tell which a pattern is in. */
const MARKERS: Record<PatternTongue, readonly string[]> = {
  danish: ["og", "til", "strik", "omg", "m", "r", "vr", "masker", "gentag", "pind", "på", "i", "fra"],
  english: ["and", "to", "knit", "rnd", "k", "st", "sts", "stitches", "repeat", "the", "from", "until", "work"],
};

const WORDS = /[\p{L}\p{N}]+/gu;

/**
 * Which language the steps are written in, by counting each language's own common
 * words: "sm" means "sammen" in a Danish pattern and "slip marker" in an English one, so
 * the glossary has to be chosen before anything is explained. A tie is Danish, the
 * household's own patterns being what most of them are.
 */
export function patternTongue(texts: readonly string[]): PatternTongue {
  const score = { danish: 0, english: 0 };
  for (const text of texts) {
    for (const [word] of text.toLowerCase().matchAll(WORDS)) {
      if (MARKERS.danish.includes(word)) score.danish++;
      if (MARKERS.english.includes(word)) score.english++;
    }
  }
  return score.english > score.danish ? "english" : "danish";
}

/**
 * Every abbreviation the steps could use, each short form once, the winning source's
 * meaning. Longest first, which is the order `splitAbbreviations` has to try them in:
 * "2 r sm" is read as "r sm" before "r".
 */
export function glossaryFor({
  own,
  pattern,
  texts,
  language,
}: {
  own: readonly { short: string; meaning: string }[];
  pattern: readonly { short: string; meaning: string }[];
  texts: readonly string[];
  language: HomeLanguage;
}): GlossEntry[] {
  const entries = new Map<string, GlossEntry>();
  const add = (short: string, meaning: string, source: GlossEntry["source"]) => {
    const key = short.trim().toLowerCase().replace(/\s+/g, " ");
    if (key && meaning.trim() && !entries.has(key)) entries.set(key, { short: key, meaning: meaning.trim(), source });
  };
  for (const entry of own) add(entry.short, entry.meaning, "own");
  for (const [short, meaning] of Object.entries(KNIT_ABBREVIATIONS[patternTongue(texts)])) add(short, meaning[language], "builtin");
  for (const entry of pattern) add(entry.short, entry.meaning, "pattern");
  return [...entries.values()].sort((a, b) => b.short.length - a.short.length || a.short.localeCompare(b.short));
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * `text` cut into plain runs and abbreviations. An abbreviation is a whole word (or run
 * of words) on its own — never inside a word, so "m" is not found in "cm" or "mærket" —
 * matched without regard to case, longest first.
 */
export function splitAbbreviations(text: string, glossary: readonly GlossEntry[]): GlossSegment[] {
  if (glossary.length === 0 || !text) return [{ text }];
  const byKey = new Map(glossary.map((entry) => [entry.short, entry]));
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])(${glossary.map((entry) => entry.short.split(" ").map(escape).join("\\s+")).join("|")})(?![\\p{L}\\p{N}])`,
    "giu",
  );
  const segments: GlossSegment[] = [];
  let at = 0;
  for (const match of text.matchAll(pattern)) {
    const entry = byKey.get(match[0].toLowerCase().replace(/\s+/g, " "));
    if (!entry) continue;
    if (match.index > at) segments.push({ text: text.slice(at, match.index) });
    segments.push({ text: match[0], entry });
    at = match.index + match[0].length;
  }
  if (at < text.length) segments.push({ text: text.slice(at) });
  return segments;
}
