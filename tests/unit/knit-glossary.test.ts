import { describe, expect, it } from "vitest";
import { glossaryFor, patternTongue, splitAbbreviations } from "@/lib/knit-glossary";

const danish = ["Strik 2 r sm, strik til 3 m før omg-start, ssk, 1 r."];
const english = ["K2tog, knit to 3 sts before the marker, sm, ssk, k1. Repeat the decrease round."];

describe("which language a pattern is in", () => {
  it("is told by its own common words", () => {
    expect(patternTongue(danish)).toBe("danish");
    expect(patternTongue(english)).toBe("english");
    expect(patternTongue([])).toBe("danish");
  });
});

describe("the glossary", () => {
  it("explains a step in the household's language from the pattern's own glossary", () => {
    const da = glossaryFor({ own: [], pattern: [], texts: english, language: "DA" });
    expect(da.find((entry) => entry.short === "sm")?.meaning).toBe("flyt mærket");
    const en = glossaryFor({ own: [], pattern: [], texts: danish, language: "EN" });
    expect(en.find((entry) => entry.short === "sm")?.meaning).toBe("together");
  });

  it("lets the knitter's own win, then the built-in, then the pattern's list", () => {
    const glossary = glossaryFor({
      own: [{ short: "SSK ", meaning: "min egen" }],
      pattern: [
        { short: "ssk", meaning: "the pattern's" },
        { short: "r", meaning: "the pattern's" },
        { short: "kryds 4 v", meaning: "special" },
      ],
      texts: danish,
      language: "DA",
    });
    const meaning = (short: string) => glossary.find((entry) => entry.short === short);
    expect(meaning("ssk")).toMatchObject({ meaning: "min egen", source: "own" });
    expect(meaning("r")).toMatchObject({ meaning: "ret", source: "builtin" });
    expect(meaning("kryds 4 v")).toMatchObject({ source: "pattern" });
    // Longest first, the order the text has to be searched in.
    expect(glossary[0]!.short).toBe("kryds 4 v");
  });
});

describe("a step cut into abbreviations", () => {
  const glossary = glossaryFor({ own: [], pattern: [{ short: "omg-start", meaning: "the round's start" }], texts: danish, language: "EN" });
  const found = (text: string) =>
    splitAbbreviations(text, glossary)
      .filter((segment) => segment.entry)
      .map((segment) => segment.text);

  it("finds whole words only, the longest first", () => {
    expect(found(danish[0]!)).toEqual(["r sm", "m", "omg-start", "ssk", "r"]);
    expect(found("Strik til arbejdet måler 30 cm fra mærket.")).toEqual([]);
  });

  it("keeps the text as written, whatever its case and spacing", () => {
    const segments = splitAbbreviations("Strik 2 R  SM.", glossary);
    expect(segments.map((segment) => segment.text).join("")).toBe("Strik 2 R  SM.");
    expect(segments.find((segment) => segment.entry)?.entry?.short).toBe("r sm");
  });

  it("is the whole text with nothing to explain", () => {
    expect(splitAbbreviations("Strik.", [])).toEqual([{ text: "Strik." }]);
  });
});
