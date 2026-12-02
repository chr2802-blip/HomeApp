import type { HomeLanguage } from "@prisma/client";
import { addMonths, differenceInCalendarDays } from "date-fns";
import { sayIn } from "@/lib/copy/say";
import { MILESTONES, MILESTONE_AGE, MILESTONE_SUGGESTIONS } from "@/lib/copy/baby";

/**
 * A baby's milestones: the first smile, the first tooth, crawling on 11 November. Each is
 * a day (`"yyyy-MM-dd"`, the household's calendar) with a title, an optional note and
 * picture, and a face — and the baby's age that day, where the birthday is known.
 *
 * Plain data and pure functions, so the page, the sheet and the dashboard read them the
 * same way and a unit test can say "born 2026-02-03" and mean it.
 */

export const MAX_MILESTONE_TITLE_LENGTH = 80;
export const MAX_MILESTONE_NOTE_LENGTH = 500;
/** The field the face picker submits under; empty is "guess from the title". */
export const MILESTONE_EMOJI_FIELD = "emoji";
/** The face a milestone nobody chose one for, and that no word in its title suggests. */
/** The tick box for a big milestone. A hidden "off" goes first under the same name, as `SeasonalField` does. */
export const MILESTONE_BIG_FIELD = "big";

/** What the form said about `big`: true, false, or undefined where it did not mention it. */
export function readMilestoneBig(formData: FormData): boolean | undefined {
  const all = formData.getAll(MILESTONE_BIG_FIELD);
  if (all.length === 0) return undefined;
  return all[all.length - 1] === "on";
}

export const DEFAULT_MILESTONE_FACE = "⭐";

/**
 * The firsts a household is offered as chips in the add sheet, in roughly the order they
 * come — with no age beside them on purpose: a list of "usually by six months" turns a
 * baby book into an exam. The words are `MILESTONE_SUGGESTIONS`; the face is here.
 */
export const SUGGESTED_MILESTONES = [
  { key: "smile", emoji: "😊" },
  { key: "laugh", emoji: "😂" },
  { key: "rollOver", emoji: "🔄" },
  { key: "firstFood", emoji: "🥣" },
  { key: "sitUp", emoji: "🪑" },
  { key: "tooth", emoji: "🦷" },
  { key: "crawl", emoji: "🐛" },
  { key: "standUp", emoji: "🧍" },
  { key: "word", emoji: "💬" },
  { key: "steps", emoji: "👣" },
  { key: "sleptThrough", emoji: "🌙" },
  { key: "haircut", emoji: "✂️" },
  { key: "nursery", emoji: "🏫" },
] as const satisfies readonly { key: keyof typeof MILESTONE_SUGGESTIONS; emoji: string }[];

/**
 * What the face picker offers: the suggestions' own faces first, then a handful for
 * everything else a family wants to remember. A fixed set for the same reason as
 * `EMOJI_CHOICES` — a form can say anything, and a tile drawing whatever arrived would
 * draw a paragraph.
 */
export const MILESTONE_EMOJI_CHOICES = [
  ...SUGGESTED_MILESTONES.map((s) => s.emoji),
  "⭐", "🎉", "🎂", "❤️", "👶", "🧸", "🛁", "🏊", "🌊", "🌳", "🚗", "✈️", "🎄", "📷", "🎵", "👋",
] as const;

const CHOSEN = new Set<string>(MILESTONE_EMOJI_CHOICES);

/**
 * Words a title is guessed from, both languages, checked in order. Substrings, like
 * `emoji.ts`, because Danish compounds carry no space ("tandfrembrud", "vuggestuestart").
 */
const GUESSES: [string[], string][] = [
  [["smil", "smile"], "😊"],
  [["grin", "laugh", "giggl", "griner"], "😂"],
  [["vend", "roll"], "🔄"],
  [["grød", "mos", "smag", "solid", "puree", "purée", "food"], "🥣"],
  [["sad ", "sidde", "sat up", "sit"], "🪑"],
  [["tand", "tænder", "tooth", "teeth"], "🦷"],
  [["kravl", "crawl"], "🐛"],
  [["rejs", "stå", "stod", "stand", "stood"], "🧍"],
  [["skridt", "gik", "går", "step", "walk"], "👣"],
  [["ord", "sagde", "word", "said", "mor", "far", "mama", "dada"], "💬"],
  [["nat", "night", "sov"], "🌙"],
  [["klip", "hair"], "✂️"],
  [["vuggestue", "dagpleje", "børnehave", "nursery", "daycare"], "🏫"],
  [["fødselsdag", "birthday"], "🎂"],
  [["bad", "bath"], "🛁"],
  [["svøm", "swim"], "🏊"],
  [["strand", "beach"], "🌊"],
  [["fly", "plane", "rejse", "trip"], "✈️"],
  [["jul", "christmas"], "🎄"],
];

/** Which face a title suggests, or the default star. */
export function guessMilestoneFace(title: string): string {
  const text = title.toLowerCase();
  for (const [words, face] of GUESSES) if (words.some((word) => text.includes(word))) return face;
  return DEFAULT_MILESTONE_FACE;
}

/** The face a milestone wears: the one somebody chose, else what its title suggests. */
export function milestoneFace(milestone: { emoji: string | null; title: string }): string {
  return milestone.emoji && CHOSEN.has(milestone.emoji) ? milestone.emoji : guessMilestoneFace(milestone.title);
}

/**
 * The picker's answer: not mentioned is left alone (`undefined`), empty is "guess"
 * (`null`), and anything off the list is ignored rather than failing the save — the same
 * reading as `readEmojiChoice`.
 */
export function readMilestoneEmoji(formData: FormData): string | null | undefined {
  if (!formData.has(MILESTONE_EMOJI_FIELD)) return undefined;
  const raw = String(formData.get(MILESTONE_EMOJI_FIELD) ?? "").trim();
  if (!raw) return null;
  return CHOSEN.has(raw) ? raw : undefined;
}

/** A `"yyyy-MM-dd"` as a date at noon UTC — pure day arithmetic, no clock involved. */
function dayDate(day: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12));
  // 2026-02-31 rolls into March: not a day anybody meant.
  return date.toISOString().slice(0, 10) === day ? date : null;
}

/** Whether a string is a real calendar day. */
export const isDay = (day: string) => dayDate(day) !== null;

/** How old the baby was on `day`, as whole months, weeks and days. Null before birth. */
export function ageParts(bornOn: string, day: string): { years: number; months: number; weeks: number; days: number } | null {
  const born = dayDate(bornOn);
  const on = dayDate(day);
  if (!born || !on || on < born) return null;
  let total = (on.getUTCFullYear() - born.getUTCFullYear()) * 12 + (on.getUTCMonth() - born.getUTCMonth());
  // `addMonths` clamps 31 January + 1 month to the end of February, which is the
  // reading a parent gives too: born on the 31st, a month old on the last of the month.
  if (addMonths(born, total) > on) total -= 1;
  const rest = differenceInCalendarDays(on, addMonths(born, total));
  return { years: Math.floor(total / 12), months: total % 12, weeks: Math.floor(rest / 7), days: rest % 7 };
}

/**
 * The baby's age on a day, in words, at the grain a parent says it: days in the first
 * week, weeks in the first month, months and weeks up to two, then years and months.
 * Null where the birthday is not known or the day came before it.
 */
export function ageOn(bornOn: string | null, day: string, language: HomeLanguage): string | null {
  if (!bornOn) return null;
  const age = ageParts(bornOn, day);
  if (!age) return null;
  const say = sayIn(language);
  const months = age.years * 12 + age.months;
  if (months === 0) {
    if (age.weeks === 0) return age.days === 0 ? say(MILESTONE_AGE.newborn) : say(MILESTONE_AGE.days, { count: age.days });
    return say(MILESTONE_AGE.weeks, { count: age.weeks });
  }
  if (months < 24) {
    const big = say(MILESTONE_AGE.months, { count: months });
    return age.weeks === 0 ? big : say(MILESTONE_AGE.two, { big, small: say(MILESTONE_AGE.weeks, { count: age.weeks }) });
  }
  const big = say(MILESTONE_AGE.years, { count: age.years });
  return age.months === 0 ? big : say(MILESTONE_AGE.two, { big, small: say(MILESTONE_AGE.months, { count: age.months }) });
}

/**
 * The same day a whole number of years before `today` — what "a year ago today" asks
 * the milestones for. 29 February is looked for on the 28th in a year without one.
 */
export function yearsAgoDays(today: string, upTo: number): { years: number; day: string }[] {
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  const out: { years: number; day: string }[] = [];
  for (let years = 1; years <= upTo; years += 1) {
    const date = new Date(Date.UTC(y - years, m - 1, d, 12));
    // Rolled into March: that year had no 29 February.
    if (date.getUTCMonth() !== m - 1) date.setUTCDate(0);
    out.push({ years, day: date.toISOString().slice(0, 10) });
  }
  return out;
}

/** How many years back "a year ago today" looks: a baby book, not an archive. */
export const MEMORY_YEARS = 10;

/**
 * The dashboard's line for a milestone that happened on this date in an earlier year.
 * It takes the greeting's one line for the whole day, over the streak and the day's
 * dinner and work, by the household's choice (2026-12-02): it comes once a year, and the
 * dinner and what is due are drawn in "Today" just below anyway.
 */
export function memoryLine(memory: { title: string; date: string }, today: string, language: HomeLanguage): string {
  const years = Number(today.slice(0, 4)) - Number(memory.date.slice(0, 4));
  const say = sayIn(language);
  // "A year", not "1 year": the one-year line is its own phrase rather than a plural's
  // `one`, because a plural's two forms must ask for the same slots.
  return years === 1
    ? say(MILESTONES.yearAgo, { title: memory.title })
    : say(MILESTONES.yearsAgo, { count: String(years), title: memory.title });
}

/** The month a milestone's day falls in, as the timeline's heading key: `"yyyy-MM"`. */
export const monthOf = (day: string) => day.slice(0, 7);
