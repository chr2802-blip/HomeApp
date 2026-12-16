import { describe, expect, it } from "vitest";
import {
  MARK_BAND,
  MAX_PATTERN_YARNS,
  PART_BYTES,
  canvasScale,
  formatBytes,
  nameFromFile,
  partCountFor,
  partSize,
  readMark,
  readPatternYarns,
  startsLikePdf,
  stepMark,
} from "@/lib/knit-pattern";
import { simplePdf } from "../../scripts/simple-pdf";

describe("parts", () => {
  it("cuts a file into parts under Vercel's 4.5 MB body limit", () => {
    expect(PART_BYTES).toBeLessThan(4.5 * 1024 * 1024 - 64 * 1024);
    expect(partCountFor(1)).toBe(1);
    expect(partCountFor(PART_BYTES)).toBe(1);
    expect(partCountFor(PART_BYTES + 1)).toBe(2);
  });

  it("knows every part's size: full but the last", () => {
    const size = PART_BYTES * 2 + 10;
    expect([0, 1, 2].map((index) => partSize(size, index))).toEqual([PART_BYTES, PART_BYTES, 10]);
    expect(partSize(size, 3)).toBe(0);
  });
});

describe("startsLikePdf", () => {
  it("reads the header, not the name", () => {
    expect(startsLikePdf(simplePdf([["# Hue"]]))).toBe(true);
    expect(startsLikePdf(new TextEncoder().encode("<html>"))).toBe(false);
  });

  it("allows a little junk before the header, as readers do", () => {
    expect(startsLikePdf(new TextEncoder().encode("\n\n%PDF-1.7"))).toBe(true);
  });
});

describe("names and sizes", () => {
  it("starts the name from the file's", () => {
    expect(nameFromFile("Sophie_Scarf.PDF")).toBe("Sophie Scarf");
    expect(nameFromFile(".pdf")).toBe("PDF");
  });

  it("writes a size the way the language does", () => {
    expect(formatBytes(800, "DA")).toBe("1 kB");
    expect(formatBytes(4.2 * 1024 * 1024, "DA")).toBe("4,2 MB");
    expect(formatBytes(4.2 * 1024 * 1024, "EN")).toBe("4.2 MB");
  });
});

describe("the mark", () => {
  it("is held to a real page and the page's height", () => {
    expect(readMark(2, 0.4)).toEqual({ page: 2, y: 0.4 });
    expect(readMark(1, 7)).toEqual({ page: 1, y: 1 });
    expect(readMark(0, 0.5)).toBeUndefined();
    expect(readMark(1.5, 0.5)).toBeUndefined();
    expect(readMark(3, 0.5, 2)).toBeUndefined();
    expect(readMark(1, "x")).toBeUndefined();
  });

  it("steps a line at a time, over to the next page and back", () => {
    const half = MARK_BAND / 2;
    expect(stepMark({ page: 1, y: 0.5 }, 1, 2).y).toBeGreaterThan(0.5);
    expect(stepMark({ page: 1, y: 1 - half }, 1, 2)).toEqual({ page: 2, y: half });
    expect(stepMark({ page: 2, y: half }, -1, 2)).toEqual({ page: 1, y: 1 - half });
  });

  it("never steps off either end of the pattern", () => {
    const half = MARK_BAND / 2;
    expect(stepMark({ page: 2, y: 1 - half }, 1, 2)).toEqual({ page: 2, y: 1 - half });
    expect(stepMark({ page: 1, y: half }, -1, 2)).toEqual({ page: 1, y: half });
  });
});

describe("canvasScale", () => {
  it("draws at the screen's density where a phone allows it", () => {
    expect(canvasScale(390, 550, 3)).toBe(3);
  });

  it("stays under what a phone will allocate for one canvas", () => {
    const scale = canvasScale(1170, 1650, 3);
    expect(1170 * scale * 1650 * scale).toBeLessThanOrEqual(12_000_000 + 1);
    expect(1650 * scale).toBeLessThanOrEqual(4096);
  });
});

describe("readPatternYarns", () => {
  it("keeps rows with a name, and their amount where given", () => {
    expect(readPatternYarns(["Alpaca", " ", "Mohair"], ["6 (7) nøgler", "200 g", ""])).toEqual([
      { name: "Alpaca", amount: "6 (7) nøgler" },
      { name: "Mohair", amount: null },
    ]);
  });

  it("asks for nothing: no rows is no yarn", () => {
    expect(readPatternYarns([], [])).toEqual([]);
  });

  it("stops at the most a pattern lists", () => {
    const names = Array.from({ length: 20 }, (_, i) => `Garn ${i}`);
    expect(readPatternYarns(names, [])).toHaveLength(MAX_PATTERN_YARNS);
  });
});
