import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { ownDb } from "@/lib/own-db";
import { addStashYarn, deleteStashYarn, setStashSkeins, updateStashYarn } from "@/app/actions/knit-stash";
import { addKnitAbbreviation, deleteKnitAbbreviation, updateKnitAbbreviation } from "@/app/actions/knit-abbreviations";
import { createHomeWithMembers, formData, signIn, submit } from "../helpers/factories";

/**
 * The yarn a knitter keeps at home and the abbreviations they keep for themselves: both
 * theirs, whichever home is on screen, and nobody else's to read or change.
 */
let admin: Awaited<ReturnType<typeof createHomeWithMembers>>["admin"];
let member: Awaited<ReturnType<typeof createHomeWithMembers>>["member"];

beforeEach(async () => {
  ({ admin, member } = await createHomeWithMembers());
  await signIn(admin);
});

describe("the yarn stash", () => {
  it("keeps a yarn with its band's numbers and price, and changes it", async () => {
    expect(
      await submit(addStashYarn, {
        name: "Isager Alpaca 2",
        color: "2s",
        batch: "1184",
        skeins: "4",
        gramsPerSkein: "50",
        metersPerSkein: "",
        pricePerSkein: "54,95",
      }),
    ).toEqual({ ok: true });
    const yarn = await prisma.knitStashYarn.findFirstOrThrow({ where: { ownerId: admin.id } });
    expect(yarn).toMatchObject({ color: "2s", batch: "1184", skeins: 4, gramsPerSkein: 50, metersPerSkein: null, pricePerSkein: 5495 });

    expect(await submit(updateStashYarn, { id: yarn.id, name: "Isager Alpaca 2", skeins: "0", pricePerSkein: "" })).toEqual({ ok: true });
    expect(await prisma.knitStashYarn.findUniqueOrThrow({ where: { id: yarn.id } })).toMatchObject({
      skeins: 0,
      color: null,
      pricePerSkein: null,
    });
  });

  it("keeps a remnant in grams, and 0 grams as none", async () => {
    expect(await submit(addStashYarn, { name: "Lima", skeins: "0", restGrams: "23" })).toEqual({ ok: true });
    const yarn = await prisma.knitStashYarn.findFirstOrThrow({ where: { ownerId: admin.id } });
    expect(yarn).toMatchObject({ skeins: 0, restGrams: 23 });
    expect(await submit(updateStashYarn, { id: yarn.id, name: "Lima", skeins: "1", restGrams: "0" })).toEqual({ ok: true });
    expect(await prisma.knitStashYarn.findUniqueOrThrow({ where: { id: yarn.id } })).toMatchObject({ skeins: 1, restGrams: null });
    expect(await submit(updateStashYarn, { id: yarn.id, name: "Lima", skeins: "1", restGrams: "lidt" })).toMatchObject({ ok: false });
  });

  it("refuses a yarn with no name, or numbers it cannot read", async () => {
    expect(await submit(addStashYarn, { name: " ", skeins: "1" })).toMatchObject({ ok: false });
    expect(await submit(addStashYarn, { name: "Lima", skeins: "-1" })).toMatchObject({ ok: false });
    expect(await submit(addStashYarn, { name: "Lima", skeins: "1", gramsPerSkein: "halvtreds" })).toMatchObject({ ok: false });
    expect(await prisma.knitStashYarn.count()).toBe(0);
  });

  it("is nobody else's", async () => {
    await submit(addStashYarn, { name: "Lima", skeins: "2" });
    const yarn = await prisma.knitStashYarn.findFirstOrThrow();
    await signIn(member);
    expect(await submit(updateStashYarn, { id: yarn.id, name: "Mine", skeins: "9" })).toMatchObject({ ok: false });
    expect(await setStashSkeins(yarn.id, 9)).toBe(false);
    await deleteStashYarn(formData({ id: yarn.id }));
    expect(await prisma.knitStashYarn.findUniqueOrThrow({ where: { id: yarn.id } })).toMatchObject({ name: "Lima", skeins: 2 });

    await signIn(admin);
    await deleteStashYarn(formData({ id: yarn.id }));
    expect(await prisma.knitStashYarn.count()).toBe(0);
  });
});

describe("a knitter's own abbreviations", () => {
  it("are kept as the glossary matches them, once each", async () => {
    expect(await submit(addKnitAbbreviation, { short: " 2 R  Sm ", meaning: "strik 2 ret sammen" })).toEqual({ ok: true });
    const entry = await prisma.knitAbbreviation.findFirstOrThrow({ where: { ownerId: admin.id } });
    expect(entry).toMatchObject({ short: "2 r sm", meaning: "strik 2 ret sammen" });
    expect(await submit(addKnitAbbreviation, { short: "2 r sm", meaning: "again" })).toMatchObject({ ok: false });
    expect(await submit(addKnitAbbreviation, { short: "kfb", meaning: "" })).toMatchObject({ ok: false });

    await submit(addKnitAbbreviation, { short: "kfb", meaning: "knit front and back" });
    expect(await submit(updateKnitAbbreviation, { id: entry.id, short: "KFB", meaning: "x" })).toMatchObject({ ok: false });
    expect(await submit(updateKnitAbbreviation, { id: entry.id, short: "2 r sm", meaning: "højrehældende" })).toEqual({ ok: true });
    expect((await prisma.knitAbbreviation.findUniqueOrThrow({ where: { id: entry.id } })).meaning).toBe("højrehældende");
  });

  it("are the knitter's alone: another may keep the same, and cannot touch theirs", async () => {
    await submit(addKnitAbbreviation, { short: "ssk", meaning: "mine" });
    const entry = await prisma.knitAbbreviation.findFirstOrThrow();
    await signIn(member);
    expect(await submit(addKnitAbbreviation, { short: "ssk", meaning: "theirs" })).toEqual({ ok: true });
    expect(await submit(updateKnitAbbreviation, { id: entry.id, short: "ssk", meaning: "stolen" })).toMatchObject({ ok: false });
    await deleteKnitAbbreviation(formData({ id: entry.id }));
    expect((await prisma.knitAbbreviation.findUniqueOrThrow({ where: { id: entry.id } })).meaning).toBe("mine");
  });
});

describe("ownDb's many-row and upsert writes", () => {
  it("stamp every row created as the owner's", async () => {
    const project = await prisma.knitProject.create({ data: { ownerId: admin.id, name: "Hue" } });
    // A row naming somebody else is still written as the owner's.
    await ownDb(admin.id).knitNeedle.createMany({
      data: [
        { ownerId: member.id, projectId: project.id, size: 350, kind: "DPN" },
        { ownerId: admin.id, projectId: project.id, size: 400, kind: "DPN" },
      ],
    });
    expect(await prisma.knitNeedle.findMany({ where: { projectId: project.id }, select: { ownerId: true } })).toEqual([
      { ownerId: admin.id },
      { ownerId: admin.id },
    ]);
  });

  it("never overwrite another person's row under the same key", async () => {
    const project = await prisma.knitProject.create({ data: { ownerId: admin.id, name: "Hue" } });
    await prisma.knitStepNote.create({ data: { ownerId: admin.id, projectId: project.id, step: 0, text: "mine" } });
    await expect(
      ownDb(member.id).knitStepNote.upsert({
        where: { projectId_step: { projectId: project.id, step: 0 } },
        create: { ownerId: member.id, projectId: project.id, step: 0, text: "theirs" },
        update: { text: "theirs" },
      }),
    ).rejects.toThrow();
    expect((await prisma.knitStepNote.findFirstOrThrow()).text).toBe("mine");
  });
});
