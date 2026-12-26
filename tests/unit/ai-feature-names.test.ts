import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

/** "knit_read" stood on Admin → System as itself, because nobody had given it a name. */
it("names every AI reader on Admin → System", () => {
  const features = readdirSync("src/lib")
    .filter((file) => file.endsWith(".ts"))
    .flatMap((file) =>
      [...readFileSync(`src/lib/${file}`, "utf8").matchAll(/recordFailedAiCall\(error, homeId, "(\w+)"/g)].map((match) => match[1]!),
    );
  expect(features.length).toBeGreaterThanOrEqual(6);
  const page = readFileSync("src/components/ai-spend.tsx", "utf8");
  for (const feature of features) expect(page, feature).toMatch(new RegExp(`^  ${feature}: AI_TIMES\\.`, "m"));
});
