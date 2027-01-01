/**
 * A knitting pattern's PDF: how it is cut into parts on the way in and out, and where
 * the knitter's mark sits on it. Plain data, shared by the browser, the route and the
 * actions, so the three cannot disagree about a part's size.
 *
 * **Why parts.** Vercel refuses a request or a response over 4.5 MB, and a designer's
 * pattern with photographs is often 5–20 MB. So the browser sends one `PART_BYTES` slice
 * per request and reads it back the same way; the server never holds more than one.
 */

/** One slice: under Vercel's 4.5 MB body limit with room for the request around it. */
export const PART_BYTES = 3 * 1024 * 1024;

/** The largest pattern kept. Past it a PDF is a book, not a pattern. */
export const MAX_PATTERN_BYTES = 40 * 1024 * 1024;

/**
 * All the patterns one person may keep. They lie in the database every household shares, so
 * without this one knitter could fill it for everybody; 300 MB is some dozens of patterns.
 */
export const MAX_PATTERNS_BYTES = 300 * 1024 * 1024;

/** How many parts a file of `size` bytes travels in. */
export function partCountFor(size: number): number {
  return Math.max(1, Math.ceil(size / PART_BYTES));
}

/** The bytes a part of a file of `size` bytes has to hold: every part full but the last. */
export function partSize(size: number, index: number): number {
  return Math.max(0, Math.min(PART_BYTES, size - index * PART_BYTES));
}

/** Whether these are a PDF's first bytes. The file's name and type are not believed. */
export function startsLikePdf(bytes: Uint8Array): boolean {
  const magic = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"
  // A PDF may carry a little junk before its header; readers look in the first kilobyte.
  const window = bytes.subarray(0, 1024);
  outer: for (let start = 0; start + magic.length <= window.length; start++) {
    for (let i = 0; i < magic.length; i++) if (window[start + i] !== magic[i]) continue outer;
    return true;
  }
  return false;
}

/** A name to start from: the file's own, without ".pdf" and with its separators as spaces. */
export function nameFromFile(fileName: string): string {
  const base = fileName.replace(/\.pdf$/i, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
  return base.slice(0, 120) || "PDF";
}

/** A size as a person reads it: "820 kB", "4,2 MB". */
export function formatBytes(bytes: number, language: "EN" | "DA"): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} kB`;
  const mb = (bytes / (1024 * 1024)).toFixed(1);
  return `${language === "DA" ? mb.replace(".", ",") : mb} MB`;
}

/**
 * The mark: the line the knitter has got to. A band across the page, `MARK_BAND` of its
 * height tall (two lines of a pattern's usual 9–10 pt type on A4), moved a line at a time
 * by `MARK_STEP`.
 */
export const MARK_BAND = 0.024;
export const MARK_STEP = 0.0135;

/**
 * A mark read from anywhere — a press, the browser's backup, a request — held to a real
 * page and to the page's height. Undefined is "not a mark at all".
 */
export function readMark(page: unknown, y: unknown, pageCount?: number): { page: number; y: number } | undefined {
  const p = Number(page);
  const at = Number(y);
  if (!Number.isInteger(p) || p < 1 || !Number.isFinite(at)) return undefined;
  if (pageCount !== undefined && p > pageCount) return undefined;
  return { page: p, y: Math.min(1, Math.max(0, at)) };
}

/**
 * Moves a mark a step down (+1) or up (-1), on to the next page past the bottom and back
 * to the previous one past the top, never off either end of the pattern.
 */
export function stepMark(mark: { page: number; y: number }, direction: 1 | -1, pageCount: number) {
  const half = MARK_BAND / 2;
  const y = mark.y + direction * MARK_STEP;
  if (y > 1 - half) {
    return mark.page < pageCount ? { page: mark.page + 1, y: half } : { page: mark.page, y: 1 - half };
  }
  if (y < half) {
    return mark.page > 1 ? { page: mark.page - 1, y: 1 - half } : { page: mark.page, y: half };
  }
  return { page: mark.page, y };
}

/** How far a page may be magnified, as multiples of the screen's width. */
export const ZOOM_LEVELS = [1, 1.5, 2, 2.5, 3] as const;

/**
 * The scale to draw a page's canvas at: its width on screen times the screen's density,
 * held under what a phone will allocate for one canvas (iOS stops at ~16.7 million
 * pixels and draws nothing past it, with no error).
 */
export function canvasScale(cssWidth: number, cssHeight: number, density: number): number {
  const MAX_PIXELS = 12_000_000;
  const MAX_EDGE = 4096;
  let scale = density;
  scale = Math.min(scale, MAX_EDGE / cssWidth, MAX_EDGE / cssHeight);
  scale = Math.min(scale, Math.sqrt(MAX_PIXELS / (cssWidth * cssHeight)));
  return Math.max(0.5, scale);
}

/** The most yarns one pattern lists: past it, a pattern is a colourwork chart's legend. */
export const MAX_PATTERN_YARNS = 12;

export type PatternYarn = { name: string; amount: string | null };

/**
 * The yarns a pattern calls for, read from paired lists of names and amounts (a form's
 * repeated fields, or the add sheet's rows). A row with no name is an empty row and is
 * dropped, whatever its amount says; nothing here is required.
 */
export function readPatternYarns(names: unknown[], amounts: unknown[]): PatternYarn[] {
  const yarns: PatternYarn[] = [];
  names.forEach((raw, index) => {
    const name = String(raw ?? "").trim().slice(0, 120);
    if (!name) return;
    const amount = String(amounts[index] ?? "").trim().slice(0, 120);
    yarns.push({ name, amount: amount || null });
  });
  return yarns.slice(0, MAX_PATTERN_YARNS);
}
