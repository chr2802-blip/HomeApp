import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Prisma } from "@prisma/client";

/**
 * The sweep deletes any picture nothing points at, so every relation that can point at
 * one has to be in its `where`. A relation left out is a picture deleted an hour after
 * it was chosen — which is what a baby milestone's picture was until this test.
 */
describe("sweepUnclaimedPhotos", () => {
  it("asks about every relation that can hold a picture", () => {
    const photo = Prisma.dmmf.datamodel.models.find((model) => model.name === "Photo")!;
    const holders = photo.fields.filter((field) => field.kind === "object" && field.isList).map((field) => field.name);
    const source = readFileSync("src/lib/photos.ts", "utf8");
    const missing = holders.filter((name) => !new RegExp(`\\b${name}: \\{ none: \\{\\} \\}`).test(source));
    expect(missing).toEqual([]);
  });
});
