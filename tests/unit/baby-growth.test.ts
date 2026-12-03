import { describe, expect, it } from "vitest";
import {
  ageInDays,
  chartSpanDays,
  lmsAt,
  measureText,
  normalCdf,
  percentileOf,
  percentileText,
  readMeasure,
  valueAtZ,
  zForPercentile,
  zScore,
  WHO_LAST_DAY,
} from "@/lib/baby-growth";

describe("the WHO tables", () => {
  it("start at the WHO's published birth medians", () => {
    expect(lmsAt("weight", "BOY", 0)![1]).toBe(3.3464);
    expect(lmsAt("length", "BOY", 0)![1]).toBe(49.8842);
    expect(lmsAt("head", "BOY", 0)![1]).toBe(34.4618);
    expect(lmsAt("weight", "GIRL", 0)![1]).toBeCloseTo(3.2322, 4);
  });

  it("give the 12-month medians the WHO's monthly tables give, between kept rows", () => {
    // WHO length-for-age, girls, 12 months: median 74.0 cm; weight-for-age, boys: 9.6 kg.
    expect(valueAtZ(lmsAt("length", "GIRL", 365)!, 0)).toBeCloseTo(74.0, 1);
    expect(valueAtZ(lmsAt("weight", "BOY", 365)!, 0)).toBeCloseTo(9.65, 1);
  });

  it("cover birth to five years and nothing outside", () => {
    expect(lmsAt("weight", "BOY", -1)).toBeNull();
    expect(lmsAt("weight", "BOY", WHO_LAST_DAY + 1)).toBeNull();
    expect(lmsAt("head", "GIRL", WHO_LAST_DAY)).not.toBeNull();
  });
});

describe("percentiles", () => {
  it("put the median at the 50th", () => {
    const lms = lmsAt("weight", "BOY", 365)!;
    expect(percentileOf("weight", "BOY", "2025-01-01", "2026-01-01", Math.round(lms[1] * 1000))).toBeCloseTo(50, 0);
  });

  it("are the inverse of the curves drawn", () => {
    for (const p of [3, 15, 85, 97]) {
      const z = zForPercentile(p);
      expect(normalCdf(z) * 100).toBeCloseTo(p, 3);
      const lms = lmsAt("head", "GIRL", 200)!;
      expect(zScore("head", valueAtZ(lms, z), lms)).toBeCloseTo(z, 6);
    }
  });

  it("follow the WHO's rule for weight past three SD", () => {
    const lms = lmsAt("weight", "GIRL", 300)!;
    const sd3 = valueAtZ(lms, 3);
    const sd2 = valueAtZ(lms, 2);
    expect(zScore("weight", sd3 + (sd3 - sd2), lms)).toBeCloseTo(4, 6);
  });

  it("cannot be told without a sex, a birthday, or before birth", () => {
    expect(percentileOf("weight", null, "2025-01-01", "2026-01-01", 9000)).toBeNull();
    expect(percentileOf("weight", "BOY", null, "2026-01-01", 9000)).toBeNull();
    expect(percentileOf("weight", "BOY", "2026-01-02", "2026-01-01", 9000)).toBeNull();
  });

  it("read whole, except at the ends", () => {
    expect(percentileText(47.4)).toBe("47");
    expect(percentileText(0.4)).toBe("<1");
    expect(percentileText(99.6)).toBe(">99");
  });
});

describe("what a form types", () => {
  it("reads a decimal comma or point into grams and millimetres", () => {
    expect(readMeasure("weight", "11,281")).toBe(11281);
    expect(readMeasure("weight", "7.4")).toBe(7400);
    expect(readMeasure("length", "68,5")).toBe(685);
    expect(readMeasure("head", " ")).toBeNull();
  });

  it("refuses grams typed as kilos, and anything not a number", () => {
    expect(readMeasure("weight", "11281")).toBe("bad");
    expect(readMeasure("length", "abc")).toBe("bad");
    expect(readMeasure("head", "-40")).toBe("bad");
  });

  it("writes it back the way the household's language writes a decimal", () => {
    expect(measureText("weight", 11281, true)).toBe("11,281");
    expect(measureText("length", 685, false)).toBe("68.5");
  });
});

describe("the chart's span", () => {
  it("is six months for a small baby and grows in steps, never past five years", () => {
    expect(chartSpanDays(30)).toBe(Math.round(6 * 30.4375));
    expect(chartSpanDays(365)).toBe(Math.round(18 * 30.4375));
    expect(chartSpanDays(WHO_LAST_DAY)).toBe(WHO_LAST_DAY);
  });

  it("counts a day's age on the calendar, not the clock", () => {
    expect(ageInDays("2026-03-28", "2026-03-30")).toBe(2);
  });
});
