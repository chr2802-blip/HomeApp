import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The two model readers' own guards, with the SDK replaced — kept apart from
 * `cook-steps.test.ts` and `recipe-normalize.test.ts` because those hand the real schemas
 * to the real converter, and a module mock here would reach them too.
 *
 * The first thing held is the one way preparing a recipe can destroy it. The answer is written
 * back over `Recipe.instructions`, so an answer about *part* of a recipe deletes the rest on
 * save, and nothing downstream can tell: the steps and the breakdown agree with each other
 * perfectly. Both ways to get such an answer are refused here — a recipe too long to send
 * whole, and an answer that ran out of room.
 */

const parse = vi.fn();

vi.mock("@anthropic-ai/sdk", () => {
  class AnthropicError extends Error {}
  class APIError extends AnthropicError {}
  class APIConnectionTimeoutError extends APIError {}
  class Anthropic {
    static AnthropicError = AnthropicError;
    static APIError = APIError;
    static APIConnectionTimeoutError = APIConnectionTimeoutError;
    messages = { parse };
  }
  return { default: Anthropic };
});

const overMonthlyLimit = vi.fn();
const recordAiUsage = vi.fn();
vi.mock("@/lib/ai-usage", () => ({ recordAiUsage, overMonthlyLimit }));

const { MAX_INPUT_CHARS, PREPARE_MAX_RETRIES, PREPARE_TIMEOUT_MS, prepareCookSteps, stepRules } = await import(
  "@/lib/cook-steps"
);
const { NORMALIZE_MAX_RETRIES, NORMALIZE_TIMEOUT_MS, normalizeRecipe } = await import("@/lib/recipe-normalize");
const { MAX_READ_BYTES, READ_MAX_RETRIES, READ_ROUTE_SECONDS, READ_TIMEOUT_MS, readKnitPattern } = await import(
  "@/lib/knit-read"
);
const { ingredientRules, languageRules } = await import("@/lib/ingredient-line");
const { LABEL_MAX_RETRIES, LABEL_TIMEOUT_MS, readLabel, readYarnLabel } = await import("@/lib/yarn-label");
const {
  sortPantryGoods,
  MAX_GOODS_PER_SORT,
  SORT_TIMEOUT_MS: PANTRY_SORT_TIMEOUT_MS,
  SORT_MAX_RETRIES: PANTRY_SORT_MAX_RETRIES,
} = await import("@/lib/pantry-sort");
const {
  sortShopAisles,
  MAX_ITEMS_PER_AISLE_SORT,
  readAisles,
  SORT_TIMEOUT_MS: AISLE_SORT_TIMEOUT_MS,
  SORT_MAX_RETRIES: AISLE_SORT_MAX_RETRIES,
} = await import("@/lib/aisle-sort");
// Read at file level, beside the rest: a cold import inside a test body counts against
// its 5s, and `recipe-import` reaches the generated Prisma client.
const { readFile } = await import("node:fs/promises");
const { FETCH_TIMEOUT_MS } = await import("@/lib/recipe-import");
const { captionSources } = await import("@/lib/reel-import");
// The real price table, beside the mock above. Loaded here rather than inside the test that
// uses it: it drags in the generated Prisma client, and a cold import of that inside a test
// body counts against the test's own 5s — which a busy Vercel build machine ran past.
const { isPricedModel } = await vi.importActual<typeof import("@/lib/ai-usage")>("@/lib/ai-usage");

// The mocked SDK's error classes, to throw the failures each reader has to tell apart.
const Sdk = (await import("@anthropic-ai/sdk")).default as unknown as {
  AnthropicError: new (message: string) => Error;
  APIError: new (message: string) => Error;
  APIConnectionTimeoutError: new (message: string) => Error;
};

const answer = (stopReason: string) => ({
  parsed_output: { title: null, ingredients: [{ name: "mel" }], steps: [{ step: "Bland.", uses: [0], minutes: null }] },
  stop_reason: stopReason,
  usage: { input_tokens: 100, output_tokens: 50 },
});

const recipe = (instructions: string) => ({ title: "Brød", ingredients: "Mel", instructions });

beforeEach(() => {
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  vi.spyOn(console, "error").mockImplementation(() => {});
  parse.mockReset();
  overMonthlyLimit.mockReset();
  overMonthlyLimit.mockResolvedValue(false);
  recordAiUsage.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("what the reader will not answer for", () => {
  it("never sends instructions longer than it may, rather than sending the start of them", async () => {
    const long = `${"Ælt dejen grundigt. ".repeat(Math.ceil(MAX_INPUT_CHARS / 20))}\nBag i 40 minutter.`;
    expect(long.length).toBeGreaterThan(MAX_INPUT_CHARS);

    const outcome = await prepareCookSteps(recipe(long), "home", "DA");

    expect(outcome).toEqual({ ok: false, reason: "unavailable" });
    expect(parse).not.toHaveBeenCalled();
  });

  it("sends instructions exactly at the limit, and sends them whole", async () => {
    parse.mockResolvedValue(answer("end_turn"));
    // Ingredients and instructions count together, since both are written back.
    const atLimit = "a".repeat(MAX_INPUT_CHARS - "Mel".length);

    const outcome = await prepareCookSteps(recipe(atLimit), "home", "DA");

    expect(outcome.ok).toBe(true);
    const sent = parse.mock.calls[0]![0].messages[0].content as string;
    expect(sent).toContain(atLimit);
  });

  it("refuses an answer that ran out of room, however well it parsed", async () => {
    parse.mockResolvedValue(answer("max_tokens"));

    const outcome = await prepareCookSteps(recipe("Ælt.\nBag."), "home", "DA");

    expect(outcome).toEqual({ ok: false, reason: "unavailable" });
  });

  it("takes an answer that finished", async () => {
    parse.mockResolvedValue(answer("end_turn"));

    const outcome = await prepareCookSteps(recipe("Ælt.\nBag."), "home", "DA");

    expect(outcome).toEqual({
      ok: true,
      title: "Brød",
      ingredients: "mel",
      instructions: "Bland.",
      steps: [{ uses: [0], minutes: null }],
    });
  });

  it("never sends ingredients and instructions that together are longer than it may", async () => {
    const outcome = await prepareCookSteps(
      { title: "Brød", ingredients: "m".repeat(MAX_INPUT_CHARS), instructions: "Bag." },
      "home",
      "DA",
    );

    expect(outcome).toEqual({ ok: false, reason: "unavailable" });
    expect(parse).not.toHaveBeenCalled();
  });

  // Written back, an answer with the ingredients missing would delete them from the recipe.
  it("refuses an answer that lost every ingredient the recipe had", async () => {
    parse.mockResolvedValue({ ...answer("end_turn"), parsed_output: { ingredients: [], steps: [{ step: "Bland.", uses: [] }] } });

    const outcome = await prepareCookSteps(recipe("Ælt.\nBag."), "home", "DA");

    expect(outcome).toEqual({ ok: false, reason: "unavailable" });
  });

  it("reads a recipe with ingredients and no steps yet, rather than skipping it", async () => {
    parse.mockResolvedValue({ ...answer("end_turn"), parsed_output: { ingredients: [{ name: "mel" }], steps: [] } });

    const outcome = await prepareCookSteps(recipe(""), "home", "DA");

    expect(outcome).toMatchObject({ ok: true, ingredients: "mel", instructions: "" });
    expect(parse).toHaveBeenCalledOnce();
  });
});

/*
 * "One way" for every recipe, however it arrived: the importer and the save are two
 * model calls, and the only thing that makes their ingredient lines the same shape is
 * that both are handed the same rules. So that is held here, word for word.
 */
describe("the ingredient rules", () => {
  it("are the same words in the importer's prompt and the save's", async () => {
    parse.mockResolvedValue(answer("end_turn"));
    await prepareCookSteps(recipe("Ælt."), "home", "DA");
    parse.mockResolvedValue({ ...answer("end_turn"), parsed_output: null });
    await normalizeRecipe(
      { kind: "page", sourceUrl: null, rawTitle: null, rawContent: "Mel", imageUrl: null, timeHintMinutes: null },
      "home",
      "DA",
    );

    const [save, importer] = parse.mock.calls.map((call) => call[0].system as string);
    expect(save).toContain(ingredientRules());
    expect(importer).toContain(ingredientRules());
    expect(save).toContain(languageRules("DA"));
    expect(importer).toContain(languageRules("DA"));
    // The importer answers the breakdown too, so an import saved untouched can be stored
    // as it was read — which is only the same answer if it was asked the same way.
    expect(save).toContain(stepRules());
    expect(importer).toContain(stepRules());
  });
});

/*
 * The monthly limit is asked inside each reader rather than at each action, so these two
 * are the whole of the proof that no way into the model forgot to ask: every action that
 * spends goes through one of these functions.
 */
describe("a home past its month's allowance", () => {
  beforeEach(() => overMonthlyLimit.mockResolvedValue(true));

  it("gets no preparing, and is told why rather than that the reader is down", async () => {
    expect(await prepareCookSteps(recipe("Ælt.\nBag."), "home", "DA")).toEqual({
      ok: false,
      reason: "over-limit",
    });
    expect(overMonthlyLimit).toHaveBeenCalledWith("home");
    expect(parse).not.toHaveBeenCalled();
  });

  it("gets no importing either", async () => {
    const raw = { kind: "page" as const, sourceUrl: null, rawTitle: null, rawContent: "Mel og vand", imageUrl: null, timeHintMinutes: null };

    expect(await normalizeRecipe(raw, "home", "DA")).toEqual({ ok: false, reason: "over-limit" });
    expect(parse).not.toHaveBeenCalled();
  });

  it("gets no pantry sorting either", async () => {
    expect(await sortPantryGoods(["Gochujang"], "home")).toEqual({ ok: false, reason: "over-limit" });
    expect(parse).not.toHaveBeenCalled();
  });

  it("gets no aisle sorting either", async () => {
    expect(await sortShopAisles(["Gochujang"], "home")).toEqual({ ok: false, reason: "over-limit" });
    expect(parse).not.toHaveBeenCalled();
  });
});

describe("the pantry's shelf reader", () => {
  it("sends every good numbered in one call, and never more than it may", async () => {
    parse.mockResolvedValue({
      parsed_output: { goods: [{ index: 0, category: "SAUCES" }] },
      stop_reason: "end_turn",
      usage: { input_tokens: 10, output_tokens: 5 },
    });
    const names = Array.from({ length: MAX_GOODS_PER_SORT + 5 }, (_, i) => `Vare ${i}`);

    const outcome = await sortPantryGoods(names, "home");

    expect(outcome).toEqual({ ok: true, categories: new Map([[0, "SAUCES"]]) });
    expect(parse).toHaveBeenCalledTimes(1);
    const sent = parse.mock.calls[0]![0].messages[0].content as string;
    expect(sent).toContain(`${MAX_GOODS_PER_SORT - 1}. Vare ${MAX_GOODS_PER_SORT - 1}`);
    expect(sent).not.toContain(`Vare ${MAX_GOODS_PER_SORT}`);
  });

  it("asks nothing about nothing", async () => {
    expect(await sortPantryGoods([], "home")).toEqual({ ok: true, categories: new Map() });
    expect(overMonthlyLimit).not.toHaveBeenCalled();
    expect(parse).not.toHaveBeenCalled();
  });

  it("answers as down, rather than throwing, when the API will not answer", async () => {
    parse.mockRejectedValue(new Error("boom"));
    expect(await sortPantryGoods(["Panko"], "home")).toEqual({ ok: false, reason: "unavailable" });
  });
});

describe("the shopping list's aisle reader", () => {
  it("sends every item numbered in one call, and never more than it may", async () => {
    parse.mockResolvedValue({
      parsed_output: { items: [{ index: 0, aisle: "SPICES_SAUCES" }] },
      stop_reason: "end_turn",
      usage: { input_tokens: 10, output_tokens: 5 },
    });
    const names = Array.from({ length: MAX_ITEMS_PER_AISLE_SORT + 5 }, (_, i) => `Vare ${i}`);

    const outcome = await sortShopAisles(names, "home");

    expect(outcome).toEqual({ ok: true, aisles: new Map([[0, "SPICES_SAUCES"]]) });
    expect(parse).toHaveBeenCalledTimes(1);
    const sent = parse.mock.calls[0]![0].messages[0].content as string;
    expect(sent).toContain(`${MAX_ITEMS_PER_AISLE_SORT - 1}. Vare ${MAX_ITEMS_PER_AISLE_SORT - 1}`);
    expect(sent).not.toContain(`Vare ${MAX_ITEMS_PER_AISLE_SORT}`);
  });

  it("asks nothing about nothing", async () => {
    expect(await sortShopAisles([], "home")).toEqual({ ok: true, aisles: new Map() });
    expect(overMonthlyLimit).not.toHaveBeenCalled();
    expect(parse).not.toHaveBeenCalled();
  });

  it("answers as down, rather than throwing, when the API will not answer", async () => {
    parse.mockRejectedValue(new Error("boom"));
    expect(await sortShopAisles(["Panko"], "home")).toEqual({ ok: false, reason: "unavailable" });
  });

  it("keeps only answers naming an item it was sent and an aisle that exists", () => {
    const read = readAisles(
      {
        items: [
          { index: 0, aisle: "frozen" },
          { index: 0, aisle: "DAIRY" },
          { index: 1, aisle: "GARDEN_CENTRE" },
          { index: 2, aisle: "DAIRY" },
          { index: 1.5, aisle: "DAIRY" },
        ],
      },
      2,
    );
    expect(read).toEqual(new Map([[0, "FROZEN"]]));
  });
});

/*
 * What goes on the wire, for the one thing the e2e stub can never tell us: whether the
 * real API accepts it. The two recipe readers are Sonnet 5.5 at `low` effort, which
 * refuses `thinking: { type: "disabled" }` — so they leave thinking at its adaptive
 * default and send only the effort. The pantry and aisle sorters are Haiku 4.5, which
 * answers `output_config.effort` with a 400 and has no adaptive thinking, so they send
 * neither. And a model this app has never priced is billed at the dearest known rate
 * and logged, so a reader's model belongs in the price table.
 */
describe("the request every reader sends", () => {
  it("names a priced model, and only the effort that model accepts", async () => {
    parse.mockResolvedValue(answer("end_turn"));
    await prepareCookSteps(recipe("Ælt."), "home", "DA");
    parse.mockResolvedValue({ ...answer("end_turn"), parsed_output: null });
    await normalizeRecipe(
      { kind: "page", sourceUrl: null, rawTitle: null, rawContent: "Mel", imageUrl: null, timeHintMinutes: null },
      "home",
      "DA",
    );
    parse.mockResolvedValue({ ...answer("end_turn"), parsed_output: { goods: [] } });
    await sortPantryGoods(["Panko"], "home");
    parse.mockResolvedValue({ ...answer("end_turn"), parsed_output: { items: [] } });
    await sortShopAisles(["Panko"], "home");
    parse.mockResolvedValue({ ...answer("end_turn"), parsed_output: { isPattern: false, sizes: [], steps: [] } });
    await readKnitPattern(new Uint8Array([37, 80, 68, 70]), "home");
    parse.mockResolvedValue({ ...answer("end_turn"), parsed_output: { isYarnLabel: false } });
    await readYarnLabel(new Uint8Array([1, 2, 3]), "image/jpeg", "home");

    expect(parse).toHaveBeenCalledTimes(6);
    for (const [request] of parse.mock.calls) {
      expect(isPricedModel(request.model)).toBe(true);
      expect(request.thinking).toBeUndefined();
    }
    const [prepare, normalize, pantry, aisle, knit, yarn] = parse.mock.calls.map(([request]) => request);
    for (const request of [prepare, normalize, knit, yarn]) {
      expect(request.model).toBe("claude-sonnet-5-5");
      expect(request.output_config.effort).toBe("low");
    }
    for (const request of [pantry, aisle]) {
      expect(request.model).toBe("claude-haiku-4-5");
      expect(request.output_config.effort).toBeUndefined();
    }
  });
});

const page = (rawContent: string) => ({
  kind: "page" as const,
  sourceUrl: null,
  rawTitle: null,
  rawContent,
  imageUrl: null,
  timeHintMinutes: null,
});

describe("the importer's own answer", () => {
  // An import saved untouched is stored as the importer read it (`reading-token.ts`), so
  // an answer that stopped short would be a recipe missing its end, stored.
  it("is refused when it ran out of room, however well it parsed", async () => {
    parse.mockResolvedValue({
      parsed_output: {
        isRecipe: true,
        title: "Brød",
        ingredients: [{ name: "mel" }],
        instructions: [{ step: "Bland.", uses: [0], minutes: null }],
        needsReview: false,
      },
      stop_reason: "max_tokens",
      usage: { input_tokens: 100, output_tokens: 8000 },
    });

    expect(await normalizeRecipe(page("Mel. Bland."), "home", "DA")).toEqual({ ok: false, reason: "unavailable" });
  });
});

/**
 * A reader that is not answering is meant to degrade — the save stores the recipe as
 * written, the import offers the plain form. That only happens if the request is still
 * alive to say so: past the route's `maxDuration` the platform cuts it off, and a
 * hand-typed recipe is lost to an error screen. The client retries a timeout, so a stuck
 * call costs its timeout once per attempt, and an import has already spent its page
 * fetches — one for a page, one per caption source for a reel — before it asks.
 */
describe("the worst case fits inside the route", () => {
  const routes = [
    "src/app/(app)/recipes/page.tsx",
    "src/app/(app)/recipes/new/page.tsx",
    "src/app/(app)/recipes/[id]/page.tsx",
    "src/app/(app)/recipes/[id]/edit/page.tsx",
    "src/app/(app)/recipes/[id]/cook/page.tsx",
  ];
  /** What is left for the database, the picture's store and the answer's way home. */
  const HEADROOM_MS = 5_000;

  async function shortestBudgetMs(files: string[] = routes) {
    const seconds = await Promise.all(
      files.map(async (file) => {
        const match = /export const maxDuration = (\d+);/.exec(await readFile(file, "utf8"));
        expect(match, `${file} sets no maxDuration`).not.toBeNull();
        return Number(match![1]);
      }),
    );
    return Math.min(...seconds) * 1000;
  }

  it("for a save, or the prepare button", async () => {
    const worst = PREPARE_TIMEOUT_MS * (PREPARE_MAX_RETRIES + 1);
    expect(worst + HEADROOM_MS).toBeLessThanOrEqual(await shortestBudgetMs());
  });

  it("for an import from a reel, which asks every caption source first", async () => {
    const sources = Math.max(
      captionSources("https://www.instagram.com/reel/ABC123/").length,
      captionSources("https://www.tiktok.com/@cook/video/123").length,
    );
    const worst = sources * FETCH_TIMEOUT_MS + NORMALIZE_TIMEOUT_MS * (NORMALIZE_MAX_RETRIES + 1);
    expect(worst + HEADROOM_MS).toBeLessThanOrEqual(await shortestBudgetMs());
  });

  it("for sorting the pantry, from the pantry page", async () => {
    const worst = PANTRY_SORT_TIMEOUT_MS * (PANTRY_SORT_MAX_RETRIES + 1);
    expect(worst + HEADROOM_MS).toBeLessThanOrEqual(await shortestBudgetMs(["src/app/(app)/pantry/page.tsx"]));
  });

  it("for sorting a list into aisles, from the list's own page", async () => {
    const worst = AISLE_SORT_TIMEOUT_MS * (AISLE_SORT_MAX_RETRIES + 1);
    expect(worst + HEADROOM_MS).toBeLessThanOrEqual(await shortestBudgetMs(["src/app/(app)/lists/[id]/page.tsx"]));
  });
});

/**
 * A call that failed after Anthropic had it is still charged (`ai-billing.ts`): an answer
 * the SDK refused against the schema, or a timeout, throws out of `parse` before any
 * `usage` can be read, and recording nothing let a home's spend run past the monthly
 * limit unseen. A refusal with a status did no work and costs nothing.
 */
describe("a call that failed after it was sent", () => {
  const readers = [
    ["cook_steps", () => prepareCookSteps(recipe("Ælt."), "home", "DA")],
    [
      "recipe_import",
      () =>
        normalizeRecipe(
          { kind: "page", sourceUrl: null, rawTitle: null, rawContent: "Mel", imageUrl: null, timeHintMinutes: null },
          "home",
          "DA",
        ),
    ],
    ["pantry_sort", () => sortPantryGoods(["Panko"], "home")],
    ["aisle_sort", () => sortShopAisles(["Panko"], "home")],
    ["knit_read", () => readKnitPattern(new Uint8Array([37, 80, 68, 70]), "home")],
    ["yarn_label", () => readYarnLabel(new Uint8Array([1, 2, 3]), "image/jpeg", "home")],
  ] as const;

  for (const [feature, read] of readers) {
    it(`${feature}: charges an answer the schema refused, at the whole max_tokens`, async () => {
      parse.mockRejectedValue(new Sdk.AnthropicError("Failed to parse structured output"));
      expect(await read()).toMatchObject({ ok: false, reason: "unavailable" });
      expect(recordAiUsage).toHaveBeenCalledTimes(1);
      const [homeId, charged, , input, output, duration] = recordAiUsage.mock.calls[0]!;
      expect([homeId, charged, duration]).toEqual(["home", feature, null]);
      expect(input).toBeGreaterThan(0);
      expect(output).toBe(parse.mock.calls[0]![0].max_tokens);
    });

    it(`${feature}: charges a timeout, and not a refusal that did no work`, async () => {
      parse.mockRejectedValue(new Sdk.APIConnectionTimeoutError("Request timed out."));
      await read();
      expect(recordAiUsage).toHaveBeenCalledTimes(1);

      recordAiUsage.mockReset();
      parse.mockRejectedValue(new Sdk.APIError("529 overloaded"));
      await read();
      parse.mockRejectedValue(new Error("boom"));
      await read();
      expect(recordAiUsage).not.toHaveBeenCalled();
    });
  }
});

describe("the knitting pattern reader", () => {
  const pdf = new Uint8Array([37, 80, 68, 70, 45]);

  it("sends the PDF itself, as a document", async () => {
    parse.mockResolvedValue({ ...answer("end_turn"), parsed_output: { isPattern: false, sizes: [], steps: [] } });
    await readKnitPattern(pdf, "home");
    const [document] = parse.mock.calls[0]![0].messages[0].content;
    expect(document).toEqual({
      type: "document",
      source: { type: "base64", media_type: "application/pdf", data: Buffer.from(pdf).toString("base64") },
    });
  });

  it("refuses a PDF the API would refuse, before sending anything", async () => {
    expect(await readKnitPattern(new Uint8Array(MAX_READ_BYTES + 1), "home")).toEqual({ ok: false, reason: "too-big" });
    expect(parse).not.toHaveBeenCalled();
  });

  it("refuses an answer cut off at max_tokens, however well it parsed", async () => {
    parse.mockResolvedValue({
      ...answer("max_tokens"),
      parsed_output: { isPattern: true, sizes: [], steps: [{ text: "Slå 80 m op.", values: [] }] },
    });
    expect(await readKnitPattern(pdf, "home")).toEqual({ ok: false, reason: "unavailable" });
  });

  it("says when the document is not a pattern", async () => {
    parse.mockResolvedValue({ ...answer("end_turn"), parsed_output: { isPattern: false, sizes: [], steps: [] } });
    expect(await readKnitPattern(pdf, "home")).toEqual({ ok: false, reason: "not-pattern" });
  });

  it("answers the steps, each count where the model put it", async () => {
    parse.mockResolvedValue({
      ...answer("end_turn"),
      parsed_output: {
        isPattern: true,
        sizes: ["S", "M"],
        steps: [
          { section: "Krop", text: "Gentag {0} gange.", values: [["3", "4"]], countSlot: 0, countWhat: "gange" },
          { section: null, text: "Strik 11 omg.", values: [], countFixed: 11 },
        ],
      },
    });
    expect(await readKnitPattern(pdf, "home")).toEqual({
      ok: true,
      reading: {
        v: 1,
        sizes: ["S", "M"],
        steps: [
          { section: "Krop", text: "Gentag {0} gange.", values: [["3", "4"]], count: { slot: 0 }, what: "gange" },
          { section: null, text: "Strik 11 omg.", values: [], count: { fixed: 11 }, what: null },
        ],
        needles: [],
        gauge: null,
        abbreviations: [],
      },
    });
  });

  it("answers the pattern's needles, gauge and own abbreviations", async () => {
    parse.mockResolvedValue({
      ...answer("end_turn"),
      parsed_output: {
        isPattern: true,
        sizes: [],
        steps: [{ section: null, text: "Strik 11 omg.", values: [], countFixed: 11 }],
        needles: [
          { sizeMm: 3.5, kind: "circular", lengthCm: 80 },
          { sizeMm: 4, kind: "dpn" },
          { sizeMm: 3.5, kind: "CIRCULAR", lengthCm: 80 },
        ],
        gauge: "22 m = 10 cm",
        abbreviations: [
          { short: "kryds 4 v", meaning: "sæt 2 m på hjælpepind foran" },
          { short: "KRYDS 4 V", meaning: "twice" },
        ],
      },
    });
    const outcome = await readKnitPattern(pdf, "home");
    expect(outcome.ok && outcome.reading.needles).toEqual([
      { size: 350, kind: "CIRCULAR", lengthCm: 80 },
      { size: 400, kind: "DPN", lengthCm: null },
    ]);
    expect(outcome.ok && outcome.reading.gauge).toBe("22 m = 10 cm");
    expect(outcome.ok && outcome.reading.abbreviations).toEqual([{ short: "kryds 4 v", meaning: "sæt 2 m på hjælpepind foran" }]);
  });

  it("gives up inside its route, in one attempt", () => {
    expect(READ_TIMEOUT_MS * (READ_MAX_RETRIES + 1)).toBeLessThan(READ_ROUTE_SECONDS * 1000);
  });

  it("is in step with the route's own maxDuration", async () => {
    const route = await readFile("src/app/api/knit-patterns/[id]/read/route.ts", "utf8");
    expect(route).toContain(`export const maxDuration = ${READ_ROUTE_SECONDS};`);
  });
});

describe("the yarn band reader", () => {
  it("sends the picture itself, as an image", async () => {
    parse.mockResolvedValue({ ...answer("end_turn"), parsed_output: { isYarnLabel: false } });
    await readYarnLabel(new Uint8Array([1, 2, 3]), "image/webp", "home");
    const [image] = parse.mock.calls[0]![0].messages[0].content;
    expect(image).toEqual({ type: "image", source: { type: "base64", media_type: "image/webp", data: "AQID" } });
  });

  it("answers what the band said, and nothing for a picture of no band", async () => {
    parse.mockResolvedValue({
      ...answer("end_turn"),
      parsed_output: { isYarnLabel: true, name: " Isager Alpaca 2 ", color: "2s", batch: "1184", gramsPerSkein: 50, metersPerSkein: 250 },
    });
    expect(await readYarnLabel(new Uint8Array([1]), "image/jpeg", "home")).toEqual({
      ok: true,
      label: { name: "Isager Alpaca 2", color: "2s", batch: "1184", gramsPerSkein: 50, metersPerSkein: 250 },
    });
    parse.mockResolvedValue({ ...answer("end_turn"), parsed_output: { isYarnLabel: false, name: "Drops" } });
    expect(await readYarnLabel(new Uint8Array([1]), "image/jpeg", "home")).toEqual({ ok: false, reason: "not-label" });
  });

  it("keeps only numbers the form can take, and calls a band with nothing legible no label", () => {
    expect(readLabel({ isYarnLabel: true, name: null, color: null, batch: "", gramsPerSkein: 0, metersPerSkein: -3 })).toBeNull();
    expect(readLabel({ isYarnLabel: true, gramsPerSkein: 49.6 })).toEqual({
      name: null,
      color: null,
      batch: null,
      gramsPerSkein: 50,
      metersPerSkein: null,
    });
  });

  it("gives up inside its route, in one attempt", () => {
    expect(LABEL_TIMEOUT_MS * (LABEL_MAX_RETRIES + 1)).toBeLessThan(60_000);
  });
});
