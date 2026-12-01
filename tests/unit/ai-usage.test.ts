import { describe, expect, it, vi } from "vitest";
import { MONTHLY_LIMIT_DKK, costMicros, formatDkk, isPricedModel } from "@/lib/ai-usage";

describe("costMicros", () => {
  it("prices a call at Sonnet 5's own rate, input and output apart", () => {
    // $2/MTok in, $10/MTok out: a million of each is $2 and $10, in millionths of a dollar.
    expect(costMicros("claude-sonnet-5", 1_000_000, 0)).toBe(2_000_000);
    expect(costMicros("claude-sonnet-5", 0, 1_000_000)).toBe(10_000_000);
  });

  it("prices Haiku 4.5 at its own rate, and still prices the Sonnet rows stored before it", () => {
    // $1/MTok in, $5/MTok out.
    expect(costMicros("claude-haiku-4-5", 1_000_000, 0)).toBe(1_000_000);
    expect(costMicros("claude-haiku-4-5", 0, 1_000_000)).toBe(5_000_000);
  });

  it("rounds once, to the nearest millionth of a dollar", () => {
    expect(costMicros("claude-sonnet-5", 3000, 1500)).toBe(21_000);
  });

  it("charges a model it has never priced at the dearest known rate, and logs it", () => {
    // Charging nothing switched the monthly limit off for any model missing from the
    // table; the dearest rate is Sonnet's $2 in and $10 out.
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(costMicros("some-future-model", 1_000_000, 1_000_000)).toBe(12_000_000);
      expect(log).toHaveBeenCalledTimes(1);
      expect(JSON.parse(String(log.mock.calls[0]![0]))).toMatchObject({
        event: "ai_unpriced_model",
        model: "some-future-model",
      });
    } finally {
      log.mockRestore();
    }
  });

  it("knows which models it has priced", () => {
    expect(isPricedModel("claude-sonnet-5-5")).toBe(true);
    expect(isPricedModel("some-future-model")).toBe(false);
    expect(isPricedModel("toString")).toBe(false);
  });
});

describe("formatDkk", () => {
  // da-DK's currency format sits the unit behind a non-breaking space (U+00A0), not an
  // ordinary one — matched here so a rendering that lost that space would fail loudly
  // rather than looking identical in every terminal that prints this file.
  it("keeps two decimals below 10 kr., the way a single call actually costs", () => {
    expect(formatDkk(0.14)).toBe("0,14 kr.");
    expect(formatDkk(0)).toBe("0 kr.");
  });

  it("drops the decimals once the amount is a home's own limit's size", () => {
    expect(formatDkk(35)).toBe("35 kr.");
    expect(Math.round(MONTHLY_LIMIT_DKK)).toBeGreaterThan(10);
  });
});
