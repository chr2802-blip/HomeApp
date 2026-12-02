import type { WardrobeKind, WardrobeOccasion, WardrobeSeason } from "@prisma/client";

/**
 * The wardrobe's fixed list of kinds, in the order the page draws them — from the top of
 * a person down, then what is carried. A fixed list by the owner's choice: an outfit is
 * put together from these, and a list somebody could grow would be one the outfit
 * builder could not reason about.
 */
export const WARDROBE_KINDS: readonly WardrobeKind[] = [
  "TOP",
  "KNIT",
  "BOTTOM",
  "DRESS",
  "OUTERWEAR",
  "SHOES",
  "BAG",
  "ACCESSORY",
];

export const WARDROBE_SEASONS: readonly WardrobeSeason[] = ["ALL_YEAR", "SUMMER", "WINTER"];
export const WARDROBE_OCCASIONS: readonly WardrobeOccasion[] = ["BOTH", "WORK", "LEISURE"];

/** The face a piece without a picture is drawn with, on the home's tint. */
export const KIND_FACE: Record<WardrobeKind, string> = {
  TOP: "👚",
  KNIT: "🧶",
  BOTTOM: "👖",
  DRESS: "👗",
  OUTERWEAR: "🧥",
  SHOES: "👟",
  BAG: "👜",
  ACCESSORY: "🧣",
};

/** The highest price kept, in whole kroner — past it is a typo, not a coat. */
export const MAX_WARDROBE_PRICE = 1_000_000;

/** A value off the list is no choice at all: the caller keeps what it had. */
export function readKind(value: unknown): WardrobeKind | null {
  return WARDROBE_KINDS.includes(value as WardrobeKind) ? (value as WardrobeKind) : null;
}

export function readSeason(value: unknown): WardrobeSeason | null {
  return WARDROBE_SEASONS.includes(value as WardrobeSeason) ? (value as WardrobeSeason) : null;
}

export function readOccasion(value: unknown): WardrobeOccasion | null {
  return WARDROBE_OCCASIONS.includes(value as WardrobeOccasion) ? (value as WardrobeOccasion) : null;
}

/**
 * A price as typed: whole kroner, a comma or a point for øre (rounded to the krone),
 * spaces and a trailing "kr" ignored. Blank is null — "not said", not free. Anything
 * else is `undefined`, which the action refuses with a reason.
 */
export function readPrice(raw: unknown): number | null | undefined {
  const text = String(raw ?? "")
    .trim()
    .replace(/\s+/g, "")
    .replace(/kr\.?$/i, "");
  if (!text) return null;
  // "1.299" in Danish is a thousand and more; "12,50" is twelve and a half.
  const normal = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(text) ? text.replace(/\./g, "").replace(",", ".") : text.replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(normal)) return undefined;
  const kroner = Math.round(Number(normal));
  return kroner <= MAX_WARDROBE_PRICE ? kroner : undefined;
}

/** A date input's value, "yyyy-MM-dd", or null for blank. Anything else is undefined. */
export function readDay(raw: unknown): string | null | undefined {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : undefined;
}

/** Whole kroner the way the household writes them: "1.299 kr" in Danish, "1,299 kr" in English. */
export function formatKroner(kroner: number, language: "EN" | "DA"): string {
  return `${kroner.toLocaleString(language === "DA" ? "da-DK" : "en-GB")} kr`;
}
