import { describe, expect, it } from "vitest";
import {
  shiftNeedleSize,
  formatNeedleSize,
  formatOre,
  knitDays,
  mixedLots,
  needleClashes,
  needleName,
  oreForInput,
  pressedAt,
  pressedLabel,
  projectCost,
  projectStatus,
  readNeedleSize,
  readOre,
  readWhole,
} from "@/lib/knitting";

describe("a project's status", () => {
  it("is read from its two days", () => {
    const today = "2026-12-15";
    expect(projectStatus({ startedOn: null, finishedOn: null }, today)).toBe("PLANNED");
    expect(projectStatus({ startedOn: "2026-11-01", finishedOn: null }, today)).toBe("ACTIVE");
    expect(projectStatus({ startedOn: "2026-11-01", finishedOn: "2026-12-01" }, today)).toBe("FINISHED");
    // Days ahead are a plan: not started until the start, not finished until the end.
    expect(projectStatus({ startedOn: "2026-12-20", finishedOn: "2027-01-10" }, today)).toBe("PLANNED");
    expect(projectStatus({ startedOn: "2026-12-01", finishedOn: "2027-01-10" }, today)).toBe("ACTIVE");
    expect(knitDays({ startedOn: "2026-12-20", finishedOn: null }, today)).toBeNull();
    expect(knitDays({ startedOn: "2026-12-10", finishedOn: "2027-01-10" }, today)).toBe(6);
  });

  it("counts the starting day as the first day on the needles", () => {
    expect(knitDays({ startedOn: "2026-12-15", finishedOn: null }, "2026-12-15")).toBe(1);
    expect(knitDays({ startedOn: "2026-12-01", finishedOn: "2026-12-03" }, "2026-12-15")).toBe(3);
    expect(knitDays({ startedOn: null, finishedOn: null }, "2026-12-15")).toBeNull();
    // Across the clocks going back, still calendar days.
    expect(knitDays({ startedOn: "2026-10-24", finishedOn: "2026-10-26" }, "2026-12-15")).toBe(3);
  });
});

describe("a price", () => {
  it("is read into øre the way it is typed", () => {
    expect(readOre("42")).toBe(4200);
    expect(readOre("42,50")).toBe(4250);
    expect(readOre("54.95")).toBe(5495);
    expect(readOre("1.299,50 kr")).toBe(129950);
    expect(readOre("")).toBeNull();
    expect(readOre("cheap")).toBeUndefined();
  });

  it("is written back in the household's own decimals", () => {
    expect(formatOre(129950, "DA")).toBe("1.299,50 kr");
    expect(formatOre(4500, "DA")).toBe("45 kr");
    expect(oreForInput(4250, "DA")).toBe("42,50");
    expect(oreForInput(4200, "EN")).toBe("42");
    expect(oreForInput(null, "DA")).toBe("");
  });
});

describe("a whole number", () => {
  it("is read within its bounds, blank as null", () => {
    expect(readWhole("4", 1, 10)).toBe(4);
    expect(readWhole("", 1, 10)).toBeNull();
    expect(readWhole("0", 1, 10)).toBeUndefined();
    expect(readWhole("2,5", 1, 10)).toBeUndefined();
  });
});

describe("a project's cost", () => {
  it("is every priced yarn line plus the rest, and says when a line has no price", () => {
    const cost = projectCost({
      costs: [{ amount: 300 }, { amount: 200 }],
      yarns: [
        { skeins: 4, pricePerSkein: 5000 },
        { skeins: 2, pricePerSkein: null },
      ],
    });
    expect(cost).toEqual({ yarn: 20000, other: 500, total: 20500, complete: false });
  });
});

describe("mixed dye lots", () => {
  it("are flagged within one yarn and colour, and a line with no lot is not held against the rest", () => {
    const mixed = mixedLots([
      { id: "a", name: "Alpaca 2", color: "Grå", batch: "1184" },
      { id: "b", name: "alpaca 2 ", color: "grå", batch: "1191" },
      { id: "c", name: "Alpaca 2", color: "Grå", batch: null },
      { id: "d", name: "Alpaca 2", color: "Rosa", batch: "7" },
    ]);
    expect([...mixed].sort()).toEqual(["a", "b"]);
  });
});

describe("a needle", () => {
  it("is read in hundredths of a millimetre and written back in the household's decimals", () => {
    expect(readNeedleSize("4")).toBe(400);
    expect(readNeedleSize("3,5")).toBe(350);
    expect(readNeedleSize("3.25 mm")).toBe(325);
    expect(readNeedleSize("huge")).toBeUndefined();
    expect(readNeedleSize("0,1")).toBeUndefined();
    expect(formatNeedleSize(350, "DA")).toBe("3,5 mm");
    expect(needleName({ size: 400, kind: "CIRCULAR", lengthCm: 80 }, "DA")).toBe("4 mm rundpind, 80 cm");
  });

  it("clashes with the same needle on another project whose days overlap, and only then", () => {
    const four = (id: string, lengthCm: number | null = 80) => ({ id, size: 400, kind: "CIRCULAR" as const, lengthCm });
    const clashes = needleClashes([
      { id: "raglan", name: "Raglan", startedOn: "2026-12-01", finishedOn: null, needles: [four("a")] },
      { id: "scarf", name: "Scarf", startedOn: "2026-12-25", finishedOn: "2027-01-10", needles: [four("b", null)] },
      { id: "hat", name: "Hat", startedOn: "2026-10-01", finishedOn: "2026-11-30", needles: [four("c")] },
      { id: "socks", name: "Socks", startedOn: "2026-12-05", finishedOn: null, needles: [four("d", 60)] },
      { id: "someday", name: "Someday", startedOn: null, finishedOn: null, needles: [four("e")] },
    ]);
    expect(clashes.get("a")).toEqual([{ id: "scarf", name: "Scarf" }]);
    expect(clashes.get("b")?.map((other) => other.id).sort()).toEqual(["raglan", "socks"]);
    // Finished before the raglan started; a different cable; no days yet.
    expect(clashes.has("c")).toBe(false);
    expect(clashes.get("d")).toEqual([{ id: "scarf", name: "Scarf" }]);
    expect(clashes.has("e")).toBe(false);
  });
});

describe("a press's moment", () => {
  it("is the phone's, held to the last month and never ahead of the server", () => {
    const now = new Date("2026-12-15T12:00:00Z");
    expect(pressedAt(now.getTime() - 60_000, now).getTime()).toBe(now.getTime() - 60_000);
    expect(pressedAt(now.getTime() + 60_000, now).getTime()).toBe(now.getTime());
    expect(pressedAt("soon", now).getTime()).toBe(now.getTime());
  });

  it("is read as today, yesterday or the day itself, on the household's clock", () => {
    const now = new Date("2026-12-15T12:00:00Z");
    expect(pressedLabel(new Date("2026-12-15T09:32:00Z"), now, "DA")).toBe("i dag kl. 10:32");
    // Half past midnight in Copenhagen is already today, though it is yesterday in UTC.
    expect(pressedLabel(new Date("2026-12-14T23:30:00Z"), now, "DA")).toBe("i dag kl. 00:30");
    expect(pressedLabel(new Date("2026-12-14T20:05:00Z"), now, "DA")).toBe("i går kl. 21:05");
    expect(pressedLabel(new Date("2026-12-14T20:05:00Z"), now, "EN")).toBe("yesterday 21:05");
  });
});

describe("moving a needle a size", () => {
  it("goes to the next size sold, and stays at either end", () => {
    expect(shiftNeedleSize(350, 1)).toBe(375);
    expect(shiftNeedleSize(350, -1)).toBe(325);
    expect(shiftNeedleSize(420, -1)).toBe(400);
    expect(shiftNeedleSize(2500, 1)).toBe(2500);
    expect(shiftNeedleSize(150, -1)).toBe(150);
  });
});
