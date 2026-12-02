import { describe, expect, it } from "vitest";
import { formatKroner, readDay, readKind, readPrice } from "@/lib/wardrobe";

describe("readPrice", () => {
  it("reads whole kroner, øre and the way a Dane writes a thousand", () => {
    expect(readPrice("499")).toBe(499);
    expect(readPrice("1.299")).toBe(1299);
    expect(readPrice("1.299,50 kr")).toBe(1300);
    expect(readPrice("12,40")).toBe(12);
    expect(readPrice("2 500")).toBe(2500);
  });
  it("is null when nothing is said, and undefined when it cannot be read", () => {
    expect(readPrice("")).toBeNull();
    expect(readPrice("  ")).toBeNull();
    expect(readPrice("cheap")).toBeUndefined();
    expect(readPrice("-5")).toBeUndefined();
    expect(readPrice("99999999")).toBeUndefined();
  });
});

describe("the readers", () => {
  it("take only what is on the list", () => {
    expect(readKind("SHOES")).toBe("SHOES");
    expect(readKind("HAT")).toBeNull();
    expect(readDay("2026-03-14")).toBe("2026-03-14");
    expect(readDay("")).toBeNull();
    expect(readDay("14/3")).toBeUndefined();
  });
  it("writes kroner in the household's own way", () => {
    expect(formatKroner(1299, "DA")).toBe("1.299 kr");
    expect(formatKroner(1299, "EN")).toBe("1,299 kr");
  });
});
