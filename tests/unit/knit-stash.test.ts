import { describe, expect, it } from "vitest";
import { answerPattern, groupStash, rankAnswers, readYarnAmount, sameYarn, type StashYarn } from "@/lib/knit-stash";

const yarn = (over: Partial<StashYarn> & { name: string }): StashYarn => ({
  id: over.name,
  color: null,
  skeins: 1,
  gramsPerSkein: null,
  metersPerSkein: null,
  ...over,
});

describe("a pattern's yarn amount", () => {
  it("reads one number per size, in the pattern's own unit", () => {
    expect(readYarnAmount("6 (7) 7 (8) 9 nøgler")).toEqual({ unit: "skeins", values: [6, 7, 7, 8, 9] });
    expect(readYarnAmount("300 (350) g")).toEqual({ unit: "grams", values: [300, 350] });
    expect(readYarnAmount("300g")).toEqual({ unit: "grams", values: [300] });
    expect(readYarnAmount("2 ngl.")).toEqual({ unit: "skeins", values: [2] });
    expect(readYarnAmount("437,5 m")).toEqual({ unit: "meters", values: [437.5] });
  });

  it("is nothing without a number or a unit it knows", () => {
    expect(readYarnAmount(null)).toBeNull();
    expect(readYarnAmount("efter behov")).toBeNull();
    expect(readYarnAmount("3 hanks")).toBeNull();
  });
});

describe("the same yarn", () => {
  it("is a run of whole words inside the other name, either way round", () => {
    expect(sameYarn("Alpaca 2", "Isager Alpaca 2")).toBe(true);
    expect(sameYarn("Isager Alpaca 2", "alpaca 2")).toBe(true);
    expect(sameYarn("Alpaca 2", "Isager Alpaca 1")).toBe(false);
    expect(sameYarn("Merino", "Merinoull")).toBe(false);
  });
});

describe("the stash grouped", () => {
  it("adds up dye lots of one colour, and leaves out what is used up", () => {
    const groups = groupStash([
      yarn({ name: "Isager Alpaca 2", color: "2s", skeins: 4, gramsPerSkein: 50 }),
      yarn({ name: "isager alpaca 2", color: "2S", skeins: 2 }),
      yarn({ name: "Isager Alpaca 2", color: "Rust", skeins: 3 }),
      yarn({ name: "Drops Baby Merino", skeins: 0 }),
    ]);
    expect(groups.map((group) => [group.color, group.skeins, group.gramsPerSkein])).toEqual([
      ["2s", 6, 50],
      ["Rust", 3, null],
    ]);
  });
});

describe("what can be knitted", () => {
  const stash = [yarn({ name: "Isager Alpaca 2", color: "2s", skeins: 7, gramsPerSkein: 50 })];

  it("says which sizes the stash covers", () => {
    const answer = answerPattern([{ name: "Alpaca 2", amount: "6 (7) 7 (8) 9 nøgler" }], stash);
    expect(answer.verdict).toBe("some");
    expect(answer.sizes).toEqual([0, 1, 2]);
    expect(answerPattern([{ name: "Alpaca 2", amount: "300 g" }], stash).verdict).toBe("all");
  });

  it("is nothing where a line has no matching yarn, or not enough for the smallest size", () => {
    expect(answerPattern([{ name: "Silk Mohair", amount: "2 ngl" }], stash).verdict).toBe("none");
    expect(answerPattern([{ name: "Alpaca 2", amount: "8 ngl" }], stash)).toMatchObject({ verdict: "none", sizes: [] });
  });

  it("cannot tell a weight from skeins whose band says no weight, and says so", () => {
    const answer = answerPattern([{ name: "Lima", amount: "200 g" }], [yarn({ name: "Hjertegarn Lima", skeins: 4 })]);
    expect(answer.verdict).toBe("unknown");
    expect(answer.lines[0]!.holds).toBeNull();
  });

  it("uses a colour for one line only, so a two-colour pattern needs two colours", () => {
    const yarns = [
      { name: "Alpaca 2", amount: "2 ngl" },
      { name: "Alpaca 2", amount: "2 ngl" },
    ];
    expect(answerPattern(yarns, stash).verdict).toBe("none");
    expect(answerPattern(yarns, [...stash, yarn({ name: "Isager Alpaca 2", color: "Rust", skeins: 2 })]).verdict).toBe("all");
  });

  it("follows the reading's number of sizes over the amount's", () => {
    expect(answerPattern([{ name: "Alpaca 2", amount: "6 nøgler" }], stash, 3)).toMatchObject({ verdict: "all", sizeCount: 3 });
  });

  it("ranks everything first, then most sizes, and nothing last", () => {
    const make = (verdict: "all" | "some" | "none" | "unknown", sizes: number[]) => ({
      answer: { verdict, sizes, sizeCount: 5, lines: [] },
    });
    const ranked = rankAnswers([make("none", []), make("some", [0]), make("unknown", [0]), make("some", [0, 1]), make("all", [0])]);
    expect(ranked.map((one) => `${one.answer.verdict}${one.answer.sizes.length}`)).toEqual(["all1", "some2", "some1", "unknown1", "none0"]);
  });
});
