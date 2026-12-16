import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { ownDb } from "@/lib/own-db";
import { homeDb } from "@/lib/home-db";
import {
  addKnitCost,
  addKnitCounter,
  addKnitNeedle,
  addKnitYarn,
  createKnitProject,
  deleteKnitCost,
  deleteKnitProject,
  setKnitCount,
  updateKnitCost,
  updateKnitProject,
  updateKnitYarn,
} from "@/app/actions/knitting";
import { createHomeWithMembers, formData, signIn, submit } from "../helpers/factories";
import { captureRedirect } from "../helpers/expect";

/**
 * Knitting is its owner's, like a wardrobe: a project, its yarn and its counters are
 * stamped with who knits them, and a housemate can neither read nor change any of it.
 */
let admin: Awaited<ReturnType<typeof createHomeWithMembers>>["admin"];
let member: Awaited<ReturnType<typeof createHomeWithMembers>>["member"];

beforeEach(async () => {
  ({ admin, member } = await createHomeWithMembers());
  await signIn(admin);
});

async function newProject(fields: Record<string, string> = {}) {
  const url = await captureRedirect(() => submit(createKnitProject, { name: "Sweater", ...fields }));
  return prisma.knitProject.findUniqueOrThrow({ where: { id: url.split("/").pop() } });
}

describe("a knitting project", () => {
  it("is saved with its days, lands on its own page, and starts with one counter", async () => {
    const project = await newProject({ startedOn: "2026-11-01" });
    expect(project).toMatchObject({ ownerId: admin.id, startedOn: "2026-11-01", finishedOn: null });
    expect(await prisma.knitCounter.count({ where: { projectId: project.id, ownerId: admin.id } })).toBe(1);
  });

  it("refuses a finish before its start and a date it cannot read", async () => {
    expect(await submit(createKnitProject, { name: "A", startedOn: "2026-11-02", finishedOn: "2026-11-01" })).toMatchObject({ ok: false });
    expect(await submit(createKnitProject, { name: "B", startedOn: "yesterday" })).toMatchObject({ ok: false });
    expect(await prisma.knitProject.count()).toBe(0);
  });

  it("is edited by its owner, and an empty day is cleared", async () => {
    const project = await newProject({ startedOn: "2026-11-01" });
    expect(await submit(updateKnitProject, { id: project.id, name: "Raglan", startedOn: "", finishedOn: "" })).toEqual({ ok: true });
    expect(await prisma.knitProject.findUniqueOrThrow({ where: { id: project.id } })).toMatchObject({ name: "Raglan", startedOn: null });
  });

  it("keeps other costs as lines of their own, each saying what it was, in øre", async () => {
    const project = await newProject();
    expect(await submit(addKnitCost, { projectId: project.id, name: "Knapper", amount: "45,50" })).toEqual({ ok: true });
    expect(await submit(addKnitCost, { projectId: project.id, name: "Opskrift", amount: "30" })).toEqual({ ok: true });
    const lines = await prisma.knitCost.findMany({ where: { projectId: project.id }, orderBy: { createdAt: "asc" } });
    expect(lines.map((line) => [line.name, line.amount, line.ownerId])).toEqual([
      ["Knapper", 4550, admin.id],
      ["Opskrift", 3000, admin.id],
    ]);

    expect(await submit(addKnitCost, { projectId: project.id, name: "", amount: "10" })).toMatchObject({ ok: false });
    expect(await submit(addKnitCost, { projectId: project.id, name: "Garnvinder", amount: "cheap" })).toMatchObject({ ok: false });
    expect(await submit(addKnitCost, { projectId: project.id, name: "Garnvinder", amount: "" })).toMatchObject({ ok: false });

    expect(await submit(updateKnitCost, { id: lines[0].id, name: "Træknapper", amount: "60" })).toEqual({ ok: true });
    expect(await prisma.knitCost.findUniqueOrThrow({ where: { id: lines[0].id } })).toMatchObject({ name: "Træknapper", amount: 6000 });

    await deleteKnitCost(formData({ id: lines[1].id }));
    expect(await prisma.knitCost.count({ where: { projectId: project.id } })).toBe(1);

    await captureRedirect(() => deleteKnitProject(formData({ id: project.id })));
    expect(await prisma.knitCost.count()).toBe(0);
  });

  it("does not let a housemate add, change or delete a cost on somebody else's project", async () => {
    const project = await newProject();
    await submit(addKnitCost, { projectId: project.id, name: "Knapper", amount: "45" });
    const line = await prisma.knitCost.findFirstOrThrow();
    await signIn(member);
    expect(await submit(addKnitCost, { projectId: project.id, name: "Mine", amount: "1" })).toMatchObject({ ok: false });
    expect(await submit(updateKnitCost, { id: line.id, name: "Mine", amount: "1" })).toMatchObject({ ok: false });
    await deleteKnitCost(formData({ id: line.id })).catch(() => {});
    expect(await prisma.knitCost.findUniqueOrThrow({ where: { id: line.id } })).toMatchObject({ name: "Knapper", amount: 4500 });
  });

  it("keeps its yarn lines with price per skein in øre, and loses them when deleted", async () => {
    const project = await newProject();
    expect(
      await submit(addKnitYarn, { projectId: project.id, name: "Alpaca 2", color: "Grå", batch: "1184", skeins: "4", pricePerSkein: "54,95" }),
    ).toEqual({ ok: true });
    const yarn = await prisma.knitYarn.findFirstOrThrow({ where: { projectId: project.id } });
    expect(yarn).toMatchObject({ ownerId: admin.id, skeins: 4, pricePerSkein: 5495, batch: "1184" });
    expect(await submit(updateKnitYarn, { id: yarn.id, name: "Alpaca 2", skeins: "0" })).toMatchObject({ ok: false });

    await captureRedirect(() => deleteKnitProject(formData({ id: project.id })));
    expect(await prisma.knitYarn.count()).toBe(0);
    expect(await prisma.knitCounter.count()).toBe(0);
  });

  it("counts to the number sent, never one further, and holds it at zero", async () => {
    const project = await newProject();
    expect(await submit(addKnitCounter, { projectId: project.id, name: "Ærme", target: "11" })).toEqual({ ok: true });
    const counter = await prisma.knitCounter.findFirstOrThrow({ where: { name: "Ærme" } });
    expect(counter.target).toBe(11);

    const pressed = Date.now() - 10 * 60_000;
    expect(await setKnitCount(counter.id, 3, pressed)).toBe(true);
    expect(await setKnitCount(counter.id, 3, Date.now())).toBe(true);
    expect((await prisma.knitCounter.findUniqueOrThrow({ where: { id: counter.id } })).count).toBe(3);
    await setKnitCount(counter.id, -5);
    expect((await prisma.knitCounter.findUniqueOrThrow({ where: { id: counter.id } })).count).toBe(0);

    // Every press that moved the count is logged, at the moment the phone pressed it; the
    // second send of 3 changed nothing and wrote nothing.
    const log = await prisma.knitCountLog.findMany({ where: { counterId: counter.id }, orderBy: { at: "asc" } });
    expect(log.map((entry) => entry.count)).toEqual([3, 0]);
    expect(log[0]).toMatchObject({ ownerId: admin.id, at: new Date(pressed) });
  });
});

describe("a needle", () => {
  it("is saved structured, and adding one already on another project in the same days says so", async () => {
    const raglan = await newProject({ startedOn: "2026-11-01" });
    expect(await submit(addKnitNeedle, { projectId: raglan.id, size: "4", kind: "CIRCULAR", lengthCm: "80" })).toEqual({ ok: true });
    expect(await prisma.knitNeedle.findFirstOrThrow({ where: { projectId: raglan.id } })).toMatchObject({
      ownerId: admin.id,
      size: 400,
      kind: "CIRCULAR",
      lengthCm: 80,
    });

    const scarf = await newProject({ name: "Scarf", startedOn: "2027-01-01", finishedOn: "2027-02-01" });
    const result = await submit(addKnitNeedle, { projectId: scarf.id, size: "4,0", kind: "CIRCULAR" });
    expect(result).toMatchObject({ ok: true, note: expect.stringContaining("Sweater") });
    expect(await submit(addKnitNeedle, { projectId: scarf.id, size: "big" })).toMatchObject({ ok: false });
  });
});

describe("somebody else's knitting", () => {
  it("cannot be read, added to, counted or changed by a housemate", async () => {
    const project = await newProject();
    const counter = await prisma.knitCounter.findFirstOrThrow({ where: { projectId: project.id } });

    await signIn(member);
    expect(await ownDb(member.id).knitProject.findMany()).toEqual([]);
    expect(await submit(updateKnitProject, { id: project.id, name: "Mine" })).toMatchObject({ ok: false });
    expect(await submit(addKnitYarn, { projectId: project.id, name: "Garn" })).toMatchObject({ ok: false });
    expect(await setKnitCount(counter.id, 9)).toBe(false);
    expect(await prisma.knitProject.findUniqueOrThrow({ where: { id: project.id } })).toMatchObject({ name: "Sweater" });
    expect((await prisma.knitCounter.findUniqueOrThrow({ where: { id: counter.id } })).count).toBe(0);
  });

  it("is refused by homeDb, which has no home to scope it by", async () => {
    const home = await prisma.homeMember.findFirstOrThrow({ where: { userId: admin.id } });
    await expect(homeDb(home.homeId).knitProject.findMany()).rejects.toThrow(/ownDb/);
  });
});
