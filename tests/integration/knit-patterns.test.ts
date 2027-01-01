import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { homeDb } from "@/lib/home-db";
import { MAX_PATTERNS_BYTES, PART_BYTES } from "@/lib/knit-pattern";
import { GET, POST } from "@/app/api/knit-patterns/[id]/[part]/route";
import {
  deleteKnitPattern,
  finishKnitPattern,
  setKnitMark,
  setKnitProjectPattern,
  startKnitPattern,
  updateKnitPattern,
} from "@/app/actions/knit-patterns";
import { simplePdf } from "../../scripts/simple-pdf";
import { createHomeWithMembers, formData, signIn, submit } from "../helpers/factories";
import { captureRedirect } from "../helpers/expect";

/**
 * A pattern is its owner's PDF, sent in parts and read back in parts. Nobody else can
 * send into it or read it, nothing serves it until every part is in, and the mark is
 * the project's.
 */
let admin: Awaited<ReturnType<typeof createHomeWithMembers>>["admin"];
let member: Awaited<ReturnType<typeof createHomeWithMembers>>["member"];
let home: Awaited<ReturnType<typeof createHomeWithMembers>>["home"];

beforeEach(async () => {
  ({ home, admin, member } = await createHomeWithMembers());
  await signIn(admin);
});

const params = (id: string, part: number | string) => ({ params: Promise.resolve({ id, part: String(part) }) });
const send = (id: string, part: number, body: Uint8Array) =>
  POST(new Request(`http://localhost/api/knit-patterns/${id}/${part}`, { method: "POST", body: Uint8Array.from(body) }), params(id, part));
const read = (id: string, part: number) => GET(new Request(`http://localhost/api/knit-patterns/${id}/${part}`), params(id, part));

/** A PDF of a given size: a real header, padded out with a comment. */
function pdfOf(size: number) {
  const bytes = new Uint8Array(size).fill(0x20);
  bytes.set(simplePdf([["# Hue"]]).subarray(0, 64));
  return bytes;
}

async function project(name = "Sweater") {
  return prisma.knitProject.create({ data: { ownerId: admin.id, name } });
}

describe("a pattern's upload", () => {
  it("goes in parts, is not served until finished, and reads back whole", async () => {
    const pdf = pdfOf(PART_BYTES + 1000);
    const started = await startKnitPattern({ name: "Hue", fileName: "hue.pdf", size: pdf.length });
    if (!started.ok) throw new Error(started.error);
    expect(started.partCount).toBe(2);

    expect((await send(started.id, 0, pdf.subarray(0, PART_BYTES))).status).toBe(204);
    expect((await read(started.id, 0)).status).toBe(404);
    expect(await finishKnitPattern(started.id)).toMatchObject({ ok: false });

    expect((await send(started.id, 1, pdf.subarray(PART_BYTES))).status).toBe(204);
    expect(await finishKnitPattern(started.id)).toEqual({ ok: true });

    const parts = await Promise.all([read(started.id, 0), read(started.id, 1)]);
    expect(parts.map((response) => response.status)).toEqual([200, 200]);
    expect(parts[0].headers.get("cache-control")).toContain("immutable");
    const whole = Buffer.concat(await Promise.all(parts.map(async (response) => Buffer.from(await response.arrayBuffer()))));
    expect(whole.equals(Buffer.from(pdf))).toBe(true);
  });

  it("refuses a first part that is not a PDF, a part of the wrong size, and a part after finishing", async () => {
    const started = await startKnitPattern({ name: "Hue", fileName: "hue.pdf", size: 100 });
    if (!started.ok) throw new Error(started.error);
    expect((await send(started.id, 0, new Uint8Array(100).fill(0x41))).status).toBe(415);
    expect((await send(started.id, 0, pdfOf(99))).status).toBe(400);
    expect((await send(started.id, 1, pdfOf(100))).status).toBe(404);
    expect((await send(started.id, 0, pdfOf(100))).status).toBe(204);
    expect(await finishKnitPattern(started.id)).toEqual({ ok: true });
    expect((await send(started.id, 0, pdfOf(100))).status).toBe(409);
  });

  it("refuses a file past the largest kept, and a pattern with no name", async () => {
    expect(await startKnitPattern({ name: "Bog", fileName: "bog.pdf", size: 41 * 1024 * 1024 })).toMatchObject({ ok: false });
    expect(await startKnitPattern({ name: " ", fileName: "x.pdf", size: 10 })).toMatchObject({ ok: false });
    expect(await prisma.knitPattern.count()).toBe(0);
  });

  it("refuses a pattern there is no room for beside the person's others, and counts nobody else's", async () => {
    const big = (ownerId: string) => ({ ownerId, name: "Bog", fileName: "bog.pdf", size: MAX_PATTERNS_BYTES / 10, partCount: 10, complete: true });
    await prisma.knitPattern.createMany({ data: Array.from({ length: 10 }, () => big(member.id)) });
    await prisma.knitPattern.createMany({ data: Array.from({ length: 9 }, () => big(admin.id)) });
    expect(await startKnitPattern({ name: "Passer", fileName: "a.pdf", size: MAX_PATTERNS_BYTES / 10 })).toMatchObject({ ok: true });
    expect(await startKnitPattern({ name: "Hue", fileName: "b.pdf", size: 1 })).toEqual({ ok: false, error: expect.stringContaining("300") });
    expect(await prisma.knitPattern.count({ where: { ownerId: admin.id } })).toBe(10);
  });

  it("keeps the yarn the pattern calls for, in order, and none is fine", async () => {
    const started = await startKnitPattern({
      name: "Raglan",
      fileName: "raglan.pdf",
      size: 100,
      yarns: [
        { name: "Alpaca", amount: "6 (7) nøgler" },
        { name: "", amount: "glemt" },
        { name: "Mohair", amount: null },
      ],
    });
    if (!started.ok) throw new Error(started.error);
    const yarns = await prisma.knitPatternYarn.findMany({ where: { patternId: started.id }, orderBy: { position: "asc" } });
    expect(yarns.map((yarn) => [yarn.name, yarn.amount, yarn.ownerId])).toEqual([
      ["Alpaca", "6 (7) nøgler", admin.id],
      ["Mohair", null, admin.id],
    ]);
    expect((await startKnitPattern({ name: "Hue", fileName: "hue.pdf", size: 100 })).ok).toBe(true);
  });

  it("puts a finished pattern on the project it was for, with no mark yet", async () => {
    const sweater = await project();
    await prisma.knitProject.update({ where: { id: sweater.id }, data: { markPage: 3, markY: 0.5 } });
    const started = await startKnitPattern({ name: "Hue", fileName: "hue.pdf", size: 100 });
    if (!started.ok) throw new Error(started.error);
    await send(started.id, 0, pdfOf(100));
    expect(await finishKnitPattern(started.id, sweater.id)).toEqual({ ok: true });
    expect(await prisma.knitProject.findUniqueOrThrow({ where: { id: sweater.id } })).toMatchObject({
      patternId: started.id,
      markPage: null,
      markY: null,
    });
  });

  it("sweeps a pattern left unfinished for an hour, with its parts", async () => {
    const old = await startKnitPattern({ name: "Gammel", fileName: "g.pdf", size: 100 });
    if (!old.ok) throw new Error(old.error);
    await send(old.id, 0, pdfOf(100));
    await prisma.knitPattern.update({ where: { id: old.id }, data: { createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000) } });
    await startKnitPattern({ name: "Ny", fileName: "n.pdf", size: 100 });
    expect(await prisma.knitPattern.findUnique({ where: { id: old.id } })).toBeNull();
    expect(await prisma.knitPatternPart.count({ where: { patternId: old.id } })).toBe(0);
  });
});

async function finished(name = "Hue") {
  const started = await startKnitPattern({ name, fileName: `${name}.pdf`, size: 100 });
  if (!started.ok) throw new Error(started.error);
  await send(started.id, 0, pdfOf(100));
  await finishKnitPattern(started.id);
  return started.id;
}

describe("a kept pattern", () => {
  it("is renamed and its yarn rewritten from the edit sheet", async () => {
    const id = await finished();
    await prisma.knitPatternYarn.create({ data: { ownerId: admin.id, patternId: id, name: "Gammelt", position: 0 } });
    expect(
      await updateKnitPattern(undefined, formData({ id, name: "Babyhue", yarnName: ["Merino", ""], yarnAmount: ["1 nøgle", ""] })),
    ).toEqual({ ok: true });
    expect(await prisma.knitPattern.findUniqueOrThrow({ where: { id } })).toMatchObject({ name: "Babyhue" });
    expect(await prisma.knitPatternYarn.findMany({ where: { patternId: id }, select: { name: true, amount: true } })).toEqual([
      { name: "Merino", amount: "1 nøgle" },
    ]);
  });

  it("is put on a project and taken off it, the mark starting over each time", async () => {
    const id = await finished();
    const sweater = await project();
    expect(await submit(setKnitProjectPattern, { projectId: sweater.id, patternId: id })).toEqual({ ok: true });
    expect(await setKnitMark(sweater.id, 2, 0.4)).toBe(true);
    expect(await prisma.knitProject.findUniqueOrThrow({ where: { id: sweater.id } })).toMatchObject({ patternId: id, markPage: 2, markY: 0.4 });

    expect(await submit(setKnitProjectPattern, { projectId: sweater.id, patternId: "" })).toEqual({ ok: true });
    expect(await prisma.knitProject.findUniqueOrThrow({ where: { id: sweater.id } })).toMatchObject({ patternId: null, markPage: null });
  });

  it("is never put on a project unfinished", async () => {
    const started = await startKnitPattern({ name: "Halv", fileName: "h.pdf", size: 100 });
    if (!started.ok) throw new Error(started.error);
    const sweater = await project();
    expect(await submit(setKnitProjectPattern, { projectId: sweater.id, patternId: started.id })).toMatchObject({ ok: false });
  });

  it("holds the mark to a page and to the page's height", async () => {
    const sweater = await project();
    expect(await setKnitMark(sweater.id, 0, 0.5)).toBe(false);
    expect(await setKnitMark(sweater.id, 1, 3)).toBe(true);
    expect(await prisma.knitProject.findUniqueOrThrow({ where: { id: sweater.id } })).toMatchObject({ markPage: 1, markY: 1 });
  });

  it("goes with its parts and yarn when deleted, leaving its projects without one", async () => {
    const id = await finished();
    await prisma.knitPatternYarn.create({ data: { ownerId: admin.id, patternId: id, name: "Merino", position: 0 } });
    const sweater = await prisma.knitProject.create({ data: { ownerId: admin.id, name: "Sweater", patternId: id } });
    expect(await captureRedirect(() => deleteKnitPattern(formData({ id })))).toBe("/patterns");
    expect(await prisma.knitPatternPart.count()).toBe(0);
    expect(await prisma.knitPatternYarn.count()).toBe(0);
    expect(await prisma.knitProject.findUniqueOrThrow({ where: { id: sweater.id } })).toMatchObject({ patternId: null });
  });
});

describe("another person", () => {
  it("can neither read, send into, rename, delete nor use a housemate's pattern", async () => {
    const id = await finished();
    const unfinished = await startKnitPattern({ name: "Halv", fileName: "h.pdf", size: 100 });
    if (!unfinished.ok) throw new Error(unfinished.error);

    await signIn(member);
    expect((await read(id, 0)).status).toBe(404);
    expect((await send(unfinished.id, 0, pdfOf(100))).status).toBe(404);
    expect(await finishKnitPattern(unfinished.id)).toMatchObject({ ok: false });
    expect(await updateKnitPattern(undefined, formData({ id, name: "Mine" }))).toMatchObject({ ok: false });
    await deleteKnitPattern(formData({ id }));
    const theirs = await prisma.knitProject.create({ data: { ownerId: member.id, name: "Theirs" } });
    expect(await submit(setKnitProjectPattern, { projectId: theirs.id, patternId: id })).toMatchObject({ ok: false });
    expect(await prisma.knitPattern.findUniqueOrThrow({ where: { id } })).toMatchObject({ name: "Hue" });
  });

  it("is not reached through homeDb at all", async () => {
    await expect(homeDb(home.id).knitPattern.findMany()).rejects.toThrow(/ownDb/);
    await expect(homeDb(home.id).knitPatternPart.findMany()).rejects.toThrow(/ownDb/);
  });
});
