import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { KnitReading } from "@/lib/knit-reading";
import { createHomeWithMembers, signIn, submit } from "../helpers/factories";

/**
 * A pattern read into steps, and a project following them: the size it is knitted in,
 * the step it is on, and a counter for a step that is a count. The model is played by a
 * function — what it answers is `ai-readers.test.ts`'s; here it is what is kept.
 */
const readKnitPattern = vi.fn();
vi.mock("@/lib/knit-read", () => ({ readKnitPattern, MAX_READ_BYTES: 22 * 1024 * 1024 }));

const { POST } = await import("@/app/api/knit-patterns/[id]/read/route");
const { countKnitStep, saveKnitStepNote, setKnitProjectPattern, setKnitSize, setKnitStep } = await import(
  "@/app/actions/knit-patterns"
);
const { shiftKnitNeedles } = await import("@/app/actions/knitting");

const READING: KnitReading = {
  v: 1,
  sizes: ["S", "M", "L"],
  steps: [
    { section: "Halskant", text: "Slå {0} m op.", values: [["88", "96", "104"]], count: null, what: null },
    { section: "Bærestykke", text: "Gentag {0} gange.", values: [["3", "4", "5"]], count: { slot: 0 }, what: "gange" },
    { section: "Ærmer", text: "Gentag 11 gange.", values: [], count: { fixed: 11 }, what: "gange" },
  ],
  needles: [
    { size: 350, kind: "CIRCULAR", lengthCm: 80 },
    { size: 400, kind: "CIRCULAR", lengthCm: 80 },
  ],
  gauge: "22 m x 30 p = 10 x 10 cm",
  abbreviations: [],
};

let admin: Awaited<ReturnType<typeof createHomeWithMembers>>["admin"];
let member: Awaited<ReturnType<typeof createHomeWithMembers>>["member"];

beforeEach(async () => {
  ({ admin, member } = await createHomeWithMembers());
  await signIn(admin);
  readKnitPattern.mockReset();
});

async function patternWith(reading: KnitReading | null = READING, ownerId = admin.id) {
  return prisma.knitPattern.create({
    data: {
      ownerId,
      name: "Raglan",
      fileName: "raglan.pdf",
      size: 5,
      partCount: 1,
      complete: true,
      reading: (reading ?? undefined) as Prisma.InputJsonValue | undefined,
      parts: { create: [{ ownerId, index: 0, data: Buffer.from("%PDF-") }] },
    },
  });
}

async function projectOn(patternId: string, data: { size?: number; step?: number } = {}) {
  return prisma.knitProject.create({ data: { ownerId: admin.id, name: "Sweater", patternId, ...data } });
}

const read = (id: string) =>
  POST(new Request(`http://localhost/api/knit-patterns/${id}/read`, { method: "POST" }), {
    params: Promise.resolve({ id }),
  });

describe("reading a pattern into steps", () => {
  it("sends the whole PDF and keeps the steps", async () => {
    const pattern = await patternWith(null);
    readKnitPattern.mockResolvedValue({ ok: true, reading: READING });
    const response = await read(pattern.id);
    expect(await response.json()).toEqual({ ok: true, steps: 3 });
    expect(Buffer.from(readKnitPattern.mock.calls[0]![0]).toString()).toBe("%PDF-");
    const stored = await prisma.knitPattern.findUniqueOrThrow({ where: { id: pattern.id } });
    expect(stored.reading).toEqual(READING);
  });

  it("says why it could not, and keeps what was there", async () => {
    const pattern = await patternWith();
    readKnitPattern.mockResolvedValue({ ok: false, reason: "not-pattern" });
    expect(await (await read(pattern.id)).json()).toEqual({ ok: false, reason: "not-pattern" });
    const stored = await prisma.knitPattern.findUniqueOrThrow({ where: { id: pattern.id } });
    expect(stored.reading).toEqual(READING);
  });

  it("again lets go of every size, step and step counter pointing into the old steps", async () => {
    const pattern = await patternWith();
    const project = await projectOn(pattern.id, { size: 1, step: 2 });
    const counter = await prisma.knitCounter.create({
      data: { ownerId: admin.id, projectId: project.id, name: "Trin 3", count: 4, target: 11, step: 2 },
    });
    readKnitPattern.mockResolvedValue({ ok: true, reading: READING });
    await read(pattern.id);
    expect(await prisma.knitProject.findUniqueOrThrow({ where: { id: project.id } })).toMatchObject({ size: null, step: null });
    expect(await prisma.knitCounter.findUniqueOrThrow({ where: { id: counter.id } })).toMatchObject({ step: null, count: 4 });
  });

  it("refuses one too big to read without counting a try", async () => {
    const pattern = await patternWith(null);
    await prisma.knitPattern.update({ where: { id: pattern.id }, data: { size: 23 * 1024 * 1024 } });
    expect(await (await read(pattern.id)).json()).toEqual({ ok: false, reason: "too-big" });
    expect(readKnitPattern).not.toHaveBeenCalled();
    expect(await prisma.loginAttempt.count()).toBe(0);
  });

  it("is nobody else's to read, nor an unfinished pattern", async () => {
    const theirs = await patternWith(null, member.id);
    expect((await read(theirs.id)).status).toBe(404);
    const unfinished = await prisma.knitPattern.create({
      data: { ownerId: admin.id, name: "Hue", fileName: "hue.pdf", size: 5, partCount: 1 },
    });
    expect((await read(unfinished.id)).status).toBe(404);
    expect(readKnitPattern).not.toHaveBeenCalled();
  });
});

describe("following the steps", () => {
  it("keeps the size and the step, and refuses ones the reading does not have", async () => {
    const project = await projectOn((await patternWith()).id);
    expect(await setKnitSize(project.id, 1)).toBe(true);
    expect(await setKnitStep(project.id, 2)).toBe(true);
    expect(await setKnitSize(project.id, 3)).toBe(false);
    expect(await setKnitStep(project.id, 3)).toBe(false);
    expect(await prisma.knitProject.findUniqueOrThrow({ where: { id: project.id } })).toMatchObject({ size: 1, step: 2 });
    expect(await setKnitStep(project.id, null)).toBe(true);
    expect((await prisma.knitProject.findUniqueOrThrow({ where: { id: project.id } })).step).toBeNull();
  });

  it("is nothing for a pattern not yet read", async () => {
    const project = await projectOn((await patternWith(null)).id);
    expect(await setKnitSize(project.id, 0)).toBe(false);
    expect(await setKnitStep(project.id, 0)).toBe(false);
  });

  it("counts a step to its number for the size, with the one counter it already has", async () => {
    const project = await projectOn((await patternWith()).id, { size: 2, step: 1 });
    const first = await countKnitStep(project.id);
    expect(first).not.toBeNull();
    expect(await countKnitStep(project.id)).toBe(first);
    expect(await prisma.knitCounter.findUniqueOrThrow({ where: { id: first! } })).toMatchObject({
      name: "Step 2: Bærestykke",
      target: 5,
      step: 1,
    });

    // A size changed afterwards moves the step counter's target with it.
    expect(await setKnitSize(project.id, 0)).toBe(true);
    expect((await prisma.knitCounter.findUniqueOrThrow({ where: { id: first! } })).target).toBe(3);
  });

  it("does not count a step that is no count, or whose number waits on a size", async () => {
    const pattern = await patternWith();
    expect(await countKnitStep((await projectOn(pattern.id, { size: 0, step: 0 })).id)).toBeNull();
    expect(await countKnitStep((await projectOn(pattern.id, { step: 1 })).id)).toBeNull();
    expect(await countKnitStep((await projectOn(pattern.id, { step: 2 })).id)).not.toBeNull();
  });

  it("starts over when the project's pattern changes", async () => {
    const project = await projectOn((await patternWith()).id, { size: 1, step: 1 });
    const counterId = await countKnitStep(project.id);
    const other = await patternWith();
    expect(await submit(setKnitProjectPattern, { projectId: project.id, patternId: other.id })).toEqual({ ok: true });
    expect(await prisma.knitProject.findUniqueOrThrow({ where: { id: project.id } })).toMatchObject({ size: null, step: null });
    expect((await prisma.knitCounter.findUniqueOrThrow({ where: { id: counterId! } })).step).toBeNull();
  });

  it("is nobody else's to move", async () => {
    const project = await projectOn((await patternWith()).id);
    await signIn(member);
    expect(await setKnitStep(project.id, 1)).toBe(false);
    expect(await countKnitStep(project.id)).toBeNull();
  });
});

describe("a note on a step", () => {
  const notes = (projectId: string) =>
    prisma.knitStepNote.findMany({ where: { projectId }, select: { step: true, text: true }, orderBy: { step: "asc" } });

  it("is kept per step, replaced by the next, and gone when emptied", async () => {
    const project = await projectOn((await patternWith()).id);
    expect(await saveKnitStepNote(project.id, 1, "  brugte 3,5  ")).toBe(true);
    expect(await saveKnitStepNote(project.id, 1, "brugte 4")).toBe(true);
    expect(await saveKnitStepNote(project.id, 2, "ærmer")).toBe(true);
    expect(await notes(project.id)).toEqual([
      { step: 1, text: "brugte 4" },
      { step: 2, text: "ærmer" },
    ]);
    expect(await saveKnitStepNote(project.id, 1, "  ")).toBe(true);
    expect(await notes(project.id)).toEqual([{ step: 2, text: "ærmer" }]);
  });

  it("is refused on a step the reading does not have, or another knitter's project", async () => {
    const project = await projectOn((await patternWith()).id);
    expect(await saveKnitStepNote(project.id, 3, "nope")).toBe(false);
    await signIn(member);
    expect(await saveKnitStepNote(project.id, 0, "nope")).toBe(false);
    expect(await notes(project.id)).toEqual([]);
  });

  it("goes when the pattern is read again, or the project's pattern changes", async () => {
    const pattern = await patternWith();
    const project = await projectOn(pattern.id);
    await saveKnitStepNote(project.id, 0, "note");
    readKnitPattern.mockResolvedValue({ ok: true, reading: READING });
    await read(pattern.id);
    expect(await notes(project.id)).toEqual([]);

    await saveKnitStepNote(project.id, 0, "note");
    const other = await patternWith();
    await submit(setKnitProjectPattern, { projectId: project.id, patternId: other.id });
    expect(await notes(project.id)).toEqual([]);
  });
});

describe("the needles a pattern calls for", () => {
  const needlesOf = (projectId: string) =>
    prisma.knitNeedle.findMany({ where: { projectId }, select: { size: true, kind: true, lengthCm: true }, orderBy: { size: "asc" } });

  it("are written onto a project with none, when it is read", async () => {
    const pattern = await patternWith(null);
    const project = await projectOn(pattern.id);
    readKnitPattern.mockResolvedValue({ ok: true, reading: READING });
    await read(pattern.id);
    expect(await needlesOf(project.id)).toEqual([
      { size: 350, kind: "CIRCULAR", lengthCm: 80 },
      { size: 400, kind: "CIRCULAR", lengthCm: 80 },
    ]);
  });

  it("are written when a read pattern is chosen, but never over needles already there", async () => {
    const project = await prisma.knitProject.create({ data: { ownerId: admin.id, name: "Sweater" } });
    await submit(setKnitProjectPattern, { projectId: project.id, patternId: (await patternWith()).id });
    expect(await needlesOf(project.id)).toHaveLength(2);

    const own = await prisma.knitProject.create({
      data: { ownerId: admin.id, name: "Hue", needles: { create: { ownerId: admin.id, size: 300, kind: "DPN" } } },
    });
    await submit(setKnitProjectPattern, { projectId: own.id, patternId: (await patternWith()).id });
    expect(await needlesOf(own.id)).toEqual([{ size: 300, kind: "DPN", lengthCm: null }]);
  });

  it("all move a size at once, for a knitter who knits tighter or looser", async () => {
    const project = await projectOn((await patternWith(null)).id);
    readKnitPattern.mockResolvedValue({ ok: true, reading: READING });
    await read(project.patternId!);
    const form = (direction: string) => {
      const data = new FormData();
      data.set("projectId", project.id);
      data.set("direction", direction);
      return data;
    };
    await shiftKnitNeedles(form("1"));
    expect((await needlesOf(project.id)).map((needle) => needle.size)).toEqual([375, 450]);
    await shiftKnitNeedles(form("-1"));
    await shiftKnitNeedles(form("-1"));
    expect((await needlesOf(project.id)).map((needle) => needle.size)).toEqual([325, 375]);

    await signIn(member);
    await shiftKnitNeedles(form("1"));
    expect((await needlesOf(project.id)).map((needle) => needle.size)).toEqual([325, 375]);
  });
});
