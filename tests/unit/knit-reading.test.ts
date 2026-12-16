import { describe, expect, it } from "vitest";
import {
  clampIndex,
  countValue,
  readKnitReading,
  stepCount,
  stepSections,
  stepText,
  type KnitStep,
} from "@/lib/knit-reading";

const step = (over: Partial<KnitStep> = {}): KnitStep => ({
  section: "Bærestykke",
  text: "Gentag omg 1-2 i alt {0} gange. Der er nu {1} m.",
  values: [
    ["22", "23", "24"],
    ["280", "292", "304"],
  ],
  count: { slot: 0 },
  what: "gange",
  ...over,
});

describe("a step read for a size", () => {
  it("fills every slot with that size's number", () => {
    expect(stepText(step(), 1, 3)).toBe("Gentag omg 1-2 i alt 23 gange. Der er nu 292 m.");
  });

  it("writes every size the pattern's way while none is chosen", () => {
    expect(stepText(step(), null, 3)).toBe("Gentag omg 1-2 i alt 22 (23) 24 gange. Der er nu 280 (292) 304 m.");
  });

  it("uses a value shared by every size whatever size is chosen", () => {
    expect(stepText(step({ text: "Strik {0} cm.", values: [["5"]] }), 2, 3)).toBe("Strik 5 cm.");
    expect(stepText(step({ text: "Strik {0} cm.", values: [["5"]] }), null, 3)).toBe("Strik 5 cm.");
  });

  it("leaves a slot with no values as written, rather than inventing one", () => {
    expect(stepText(step({ text: "Strik {3} cm.", values: [] }), 0, 3)).toBe("Strik {3} cm.");
  });

  it("writes a size the step skips as a dash", () => {
    expect(stepText(step({ text: "Tag {0} ud.", values: [["2", "", "4"]] }), null, 3)).toBe("Tag 2 (–) 4 ud.");
  });
});

describe("what a step counts to", () => {
  it("is the counted slot's number for the size", () => {
    expect(stepCount(step(), 2, 3)).toBe(24);
  });

  it("is not known until a size is chosen, when sizes differ", () => {
    expect(stepCount(step(), null, 3)).toBeNull();
  });

  it("is a fixed number for every size", () => {
    expect(stepCount(step({ count: { fixed: 11 } }), null, 3)).toBe(11);
  });

  it("is nothing for a step that is not a count, or a value that is not a whole number", () => {
    expect(stepCount(step({ count: null }), 0, 3)).toBeNull();
    expect(stepCount(step({ values: [["10-12"]] }), 0, 3)).toBeNull();
    expect(countValue("–")).toBeNull();
    expect(countValue("0")).toBeNull();
    expect(countValue(" 7 ")).toBe(7);
  });
});

describe("a stored reading", () => {
  it("is none when nothing was read", () => {
    expect(readKnitReading(null)).toBeNull();
    expect(readKnitReading({ sizes: ["S"] })).toBeNull();
    expect(readKnitReading({ steps: [] })).toBeNull();
  });

  it("drops a step with no text and a count pointing nowhere, and keeps the rest", () => {
    const reading = readKnitReading({
      sizes: ["S", " ", "M"],
      steps: [
        { text: "  " },
        { section: "", text: "Slå {0} m op.", values: [["88", 96]], count: { slot: 4 } },
        { text: "Strik 3 omg.", count: { fixed: 3 }, what: "omgange" },
      ],
    });
    expect(reading?.sizes).toEqual(["S", "M"]);
    expect(reading?.steps).toEqual([
      { section: null, text: "Slå {0} m op.", values: [["88", "96"]], count: null, what: null },
      { section: null, text: "Strik 3 omg.", values: [], count: { fixed: 3 }, what: "omgange" },
    ]);
    // Read before needles and abbreviations were: none of either, rather than no reading.
    expect(reading).toMatchObject({ needles: [], gauge: null, abbreviations: [] });
  });

  it("keeps needles it can use, once each, and the pattern's abbreviations once each", () => {
    const reading = readKnitReading({
      steps: [{ text: "Strik." }],
      needles: [
        { size: 350, kind: "CIRCULAR", lengthCm: 80 },
        { size: 350, kind: "CIRCULAR", lengthCm: 80 },
        { size: 400, kind: "HOOK", lengthCm: 5 },
        { size: 50, kind: "DPN" },
        "4 mm",
      ],
      abbreviations: [
        { short: "ssk", meaning: "slip, slip, knit" },
        { short: "SSK", meaning: "again" },
        { short: "", meaning: "nothing" },
        { short: "m1", meaning: " " },
      ],
    });
    expect(reading?.needles).toEqual([
      { size: 350, kind: "CIRCULAR", lengthCm: 80 },
      { size: 400, kind: "CIRCULAR", lengthCm: null },
    ]);
    expect(reading?.abbreviations).toEqual([{ short: "ssk", meaning: "slip, slip, knit" }]);
  });
});

describe("where the knitter is", () => {
  it("is held to the steps there are", () => {
    expect(clampIndex(null, 4)).toBeNull();
    expect(clampIndex(9, 4)).toBe(3);
    expect(clampIndex(-1, 4)).toBe(0);
    expect(clampIndex(2, 0)).toBeNull();
  });

  it("groups the steps under their headings, in order", () => {
    const reading = readKnitReading({
      steps: [
        { section: "A", text: "1" },
        { section: "A", text: "2" },
        { section: "B", text: "3" },
      ],
    })!;
    expect(stepSections(reading).map((group) => [group.section, group.steps.map(({ index }) => index)])).toEqual([
      ["A", [0, 1]],
      ["B", [2]],
    ]);
  });
});
