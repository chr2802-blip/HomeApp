import { describe, expect, it } from "vitest";
import { Prisma } from "@prisma/client";
import { OWNED_MODELS } from "@/lib/own-db";

describe("ownDb", () => {
  it("scopes every model that carries an ownerId, and nothing else", () => {
    const withOwner = Prisma.dmmf.datamodel.models
      .filter((model) => model.fields.some((field) => field.name === "ownerId"))
      .map((model) => model.name)
      .sort();
    expect([...OWNED_MODELS].sort()).toEqual(withOwner);
  });
});
