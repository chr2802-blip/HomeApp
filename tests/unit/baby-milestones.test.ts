import { describe, expect, it } from "vitest";
import { ageOn, ageParts, guessMilestoneFace, memoryLine, milestoneFace, readMilestoneBig, readMilestoneEmoji, yearsAgoDays } from "@/lib/baby-milestones";

describe("ageParts", () => {
  it("counts whole months, then weeks and days", () => {
    expect(ageParts("2026-02-03", "2026-11-17")).toEqual({ years: 0, months: 9, weeks: 2, days: 0 });
    expect(ageParts("2026-02-03", "2026-02-03")).toEqual({ years: 0, months: 0, weeks: 0, days: 0 });
  });
  it("reads the 31st a month on as the end of a shorter month", () => {
    expect(ageParts("2026-01-31", "2026-02-28")).toMatchObject({ months: 1, weeks: 0, days: 0 });
    expect(ageParts("2026-01-31", "2026-02-27")).toMatchObject({ months: 0, weeks: 3, days: 6 });
  });
  it("is null before birth and for a day that is not one", () => {
    expect(ageParts("2026-02-03", "2026-02-02")).toBeNull();
    expect(ageParts("2026-02-31", "2026-03-10")).toBeNull();
  });
});

describe("ageOn", () => {
  it("says it at the grain a parent does, in both languages", () => {
    expect(ageOn("2026-02-03", "2026-02-03", "DA")).toBe("Nyfødt");
    expect(ageOn("2026-02-03", "2026-02-06", "EN")).toBe("3 days");
    expect(ageOn("2026-02-03", "2026-02-17", "DA")).toBe("2 uger");
    expect(ageOn("2026-02-03", "2026-11-17", "DA")).toBe("9 måneder og 2 uger");
    expect(ageOn("2026-02-03", "2026-03-03", "EN")).toBe("1 month");
    expect(ageOn("2024-02-03", "2026-05-10", "EN")).toBe("2 years and 3 months");
  });
  it("is null with no birthday", () => {
    expect(ageOn(null, "2026-02-03", "EN")).toBeNull();
  });
});

describe("faces", () => {
  it("guesses from the title in either language, and stars the rest", () => {
    expect(guessMilestoneFace("Lærte at kravle")).toBe("🐛");
    expect(guessMilestoneFace("First tooth")).toBe("🦷");
    expect(guessMilestoneFace("Besøgte mormor")).not.toBe("");
    expect(guessMilestoneFace("Zzzq")).toBe("⭐");
  });
  it("prefers a chosen face, and ignores one off the list", () => {
    expect(milestoneFace({ emoji: "🎉", title: "Første tand" })).toBe("🎉");
    expect(milestoneFace({ emoji: "💩", title: "Første tand" })).toBe("🦷");
  });
  it("reads the picker: absent is untouched, empty is guess, off the list is ignored", () => {
    const form = (value?: string) => {
      const data = new FormData();
      if (value !== undefined) data.set("emoji", value);
      return data;
    };
    expect(readMilestoneEmoji(form())).toBeUndefined();
    expect(readMilestoneEmoji(form(""))).toBeNull();
    expect(readMilestoneEmoji(form("🎉"))).toBe("🎉");
    expect(readMilestoneEmoji(form("a paragraph"))).toBeUndefined();
  });
});

describe("a year ago today", () => {
  it("finds the same date in earlier years, 29 February on the 28th", () => {
    expect(yearsAgoDays("2026-12-02", 2)).toEqual([
      { years: 1, day: "2025-12-02" },
      { years: 2, day: "2024-12-02" },
    ]);
    expect(yearsAgoDays("2028-02-29", 1)).toEqual([{ years: 1, day: "2027-02-28" }]);
  });
  it("counts the years in the line", () => {
    expect(memoryLine({ title: "Første tand", date: "2025-12-02" }, "2026-12-02", "DA")).toBe("For et år siden i dag: Første tand");
    expect(memoryLine({ title: "First steps", date: "2024-12-02" }, "2026-12-02", "EN")).toBe("2 years ago today: First steps");
  });
});

describe("readMilestoneBig", () => {
  const form = (...values: string[]) => {
    const data = new FormData();
    for (const value of values) data.append("big", value);
    return data;
  };
  it("reads the last of the hidden off and the ticked on", () => {
    expect(readMilestoneBig(form())).toBeUndefined();
    expect(readMilestoneBig(form("off"))).toBe(false);
    expect(readMilestoneBig(form("off", "on"))).toBe(true);
  });
});
