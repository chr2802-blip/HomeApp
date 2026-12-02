import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { ownDb } from "@/lib/own-db";
import { homeDb } from "@/lib/home-db";
import { createWardrobeItem, deleteWardrobeItem, updateWardrobeItem } from "@/app/actions/wardrobe";
import { createHomeWithMembers, formData, signIn, submit } from "../helpers/factories";

/**
 * A wardrobe is its owner's, whichever home is on screen: nobody in the same home can
 * read, change or delete another person's clothes, and each piece is stamped with who
 * wears it rather than where it was added.
 */
let admin: Awaited<ReturnType<typeof createHomeWithMembers>>["admin"];
let member: Awaited<ReturnType<typeof createHomeWithMembers>>["member"];

beforeEach(async () => {
  ({ admin, member } = await createHomeWithMembers());
  await signIn(admin);
});

const piece = (name: string) => prisma.wardrobeItem.findFirstOrThrow({ where: { name } });

describe("a piece of clothing", () => {
  it("is saved with its kind, season, occasion, price and day, and belongs to whoever added it", async () => {
    const result = await submit(createWardrobeItem, {
      name: "Uldfrakke",
      kind: "OUTERWEAR",
      season: "WINTER",
      occasion: "WORK",
      price: "2.499",
      boughtOn: "2024-11-02",
    });
    expect(result).toEqual({ ok: true });
    expect(await piece("Uldfrakke")).toMatchObject({
      ownerId: admin.id,
      kind: "OUTERWEAR",
      season: "WINTER",
      occasion: "WORK",
      price: 2499,
      boughtOn: "2024-11-02",
    });
  });

  it("leaves a price and a day out when they are not said, and refuses one it cannot read", async () => {
    expect(await submit(createWardrobeItem, { name: "Tørklæde", kind: "ACCESSORY", price: "", boughtOn: "" })).toEqual({ ok: true });
    expect(await piece("Tørklæde")).toMatchObject({ price: null, boughtOn: null, season: "ALL_YEAR", occasion: "BOTH" });
    expect(await submit(createWardrobeItem, { name: "Sko", kind: "SHOES", price: "cheap" })).toMatchObject({ ok: false });
    expect(await prisma.wardrobeItem.count({ where: { name: "Sko" } })).toBe(0);
  });

  it("is edited by its owner", async () => {
    await submit(createWardrobeItem, { name: "Jeans", kind: "BOTTOM" });
    const jeans = await piece("Jeans");
    expect(await submit(updateWardrobeItem, { id: jeans.id, name: "Mørke jeans", kind: "BOTTOM", season: "WINTER", price: "799" })).toEqual({ ok: true });
    expect(await piece("Mørke jeans")).toMatchObject({ season: "WINTER", price: 799 });
  });
});

describe("somebody else's wardrobe", () => {
  it("cannot be read, changed or deleted by a housemate", async () => {
    await submit(createWardrobeItem, { name: "Kjole", kind: "DRESS" });
    const dress = await piece("Kjole");

    await signIn(member);
    expect(await ownDb(member.id).wardrobeItem.findMany()).toEqual([]);
    expect(await submit(updateWardrobeItem, { id: dress.id, name: "Min nu", kind: "DRESS" })).toMatchObject({ ok: false });
    await deleteWardrobeItem(formData({ id: dress.id }));
    expect(await piece("Kjole")).toMatchObject({ ownerId: admin.id, name: "Kjole" });
  });

  it("is refused by homeDb, which has no home to scope it by", async () => {
    const home = await prisma.homeMember.findFirstOrThrow({ where: { userId: admin.id } });
    await expect(homeDb(home.homeId).wardrobeItem.findMany()).rejects.toThrow(/ownDb/);
  });
});
