"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireHomeUser } from "@/lib/auth";
import { ownDb } from "@/lib/own-db";
import { homeDb } from "@/lib/home-db";
import { optionalText, readForm, requiredText } from "@/lib/form";
import { readPhotoChoice } from "@/lib/photos";
import { PHOTO_FIELD } from "@/lib/photo-file";
import { safeExternalHref } from "@/lib/embed";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { sayIn, type Say } from "@/lib/copy/say";
import { KNIT } from "@/lib/copy/knitting";
import {
  MAX_COUNT,
  MAX_NEEDLE_LENGTH_CM,
  MAX_SKEINS,
  clampCount,
  needleClashes,
  pressedAt,
  readKnitDay,
  readNeedleKind,
  readNeedleSize,
  readOre,
  readWhole,
  shiftNeedleSize,
} from "@/lib/knitting";
import { namesInWords } from "@/lib/pantry";
import type { HomeLanguage } from "@prisma/client";

/**
 * A person's knitting: their projects, the yarn on each and its row counters. All of it
 * is theirs, not the home's, so every query goes through `ownDb(user.id)` and another
 * person's id is simply not found.
 */

function projectSchema(say: Say) {
  return z.object({
    name: requiredText(say(KNIT.nameRequired)),
    notes: optionalText,
    patternUrl: z
      .string()
      .trim()
      .optional()
      .superRefine((raw, context) => {
        if (raw && !safeExternalHref(raw)) context.addIssue({ code: "custom", message: say(KNIT.patternUrlInvalid) });
      })
      .transform((raw) => (raw ? safeExternalHref(raw) : null)),
  });
}

function readProjectDetails(formData: FormData, say: Say) {
  const startedOn = readKnitDay(formData.get("startedOn"));
  const finishedOn = readKnitDay(formData.get("finishedOn"));
  if (startedOn === undefined || finishedOn === undefined) return { ok: false as const, error: say(KNIT.dayInvalid) };
  // "yyyy-MM-dd" sorts as it reads, so the strings compare as the days do.
  if (startedOn && finishedOn && finishedOn < startedOn) return { ok: false as const, error: say(KNIT.finishedBeforeStart) };
  return { ok: true as const, startedOn, finishedOn };
}

/**
 * Removes a project's picture once nothing points at it. Filed under whichever home was
 * on screen when it was chosen, like a wardrobe piece's, so it is found by id and
 * deleted through its own home.
 */
async function discardKnitPhoto(photoId: string | null) {
  if (!photoId) return;
  // eslint-disable-next-line no-restricted-syntax -- a person's own picture may be filed under any of their homes; only its home is read, to delete it through homeDb
  const photo = await prisma.photo.findUnique({ where: { id: photoId }, select: { homeId: true } });
  if (photo) await homeDb(photo.homeId).photo.deleteMany({ where: { id: photoId } });
}

async function readKnitPhoto(formData: FormData, homeId: string, language: HomeLanguage, current: string | null) {
  const raw = formData.get(PHOTO_FIELD);
  if (raw !== null && current && String(raw).trim() === current) return { ok: true as const, photoId: current };
  return readPhotoChoice(formData, homeId, language);
}

function refreshKnitting(projectId?: string) {
  revalidatePath("/knitting");
  if (projectId) revalidatePath(`/knitting/${projectId}`, "layout");
}

export async function createKnitProject(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const form = readForm(projectSchema(say), formData, user.homeLanguage);
  if (!form.ok) return fail(form.error);
  const details = readProjectDetails(formData, say);
  if (!details.ok) return fail(details.error);
  const photo = await readPhotoChoice(formData, user.homeId, user.homeLanguage);
  if (!photo.ok) return fail(photo.error);

  const project = await ownDb(user.id).knitProject.create({
    data: {
      ownerId: user.id,
      ...form.fields,
      startedOn: details.startedOn,
      finishedOn: details.finishedOn,
      photoId: photo.photoId ?? null,
      // Every project starts with one counter, so the page's first visit can count.
      counters: { create: { ownerId: user.id, name: say(KNIT.defaultCounterName) } },
    },
  });
  refreshKnitting();
  redirect(`/knitting/${project.id}`);
}

export async function updateKnitProject(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const db = ownDb(user.id);
  const project = await db.knitProject.findUnique({ where: { id: String(formData.get("id")) } });
  if (!project) return fail(say(KNIT.projectGone));

  const form = readForm(projectSchema(say), formData, user.homeLanguage);
  if (!form.ok) return fail(form.error);
  const details = readProjectDetails(formData, say);
  if (!details.ok) return fail(details.error);
  const photo = await readKnitPhoto(formData, user.homeId, user.homeLanguage, project.photoId);
  if (!photo.ok) return fail(photo.error);

  await db.knitProject.update({
    where: { id: project.id },
    data: {
      ...form.fields,
      startedOn: details.startedOn,
      finishedOn: details.finishedOn,
      ...(photo.photoId !== undefined ? { photoId: photo.photoId } : {}),
    },
  });
  if (photo.photoId !== undefined && photo.photoId !== project.photoId) await discardKnitPhoto(project.photoId);
  refreshKnitting(project.id);
  return ok();
}

export async function deleteKnitProject(formData: FormData) {
  const user = await requireHomeUser();
  const db = ownDb(user.id);
  const project = await db.knitProject.findUnique({ where: { id: String(formData.get("id")) } });
  if (!project) return;
  // Its yarn lines and counters go with it (Cascade).
  await db.knitProject.delete({ where: { id: project.id } });
  await discardKnitPhoto(project.photoId);
  refreshKnitting();
  redirect("/knitting");
}

function yarnSchema(say: Say) {
  return z.object({ name: requiredText(say(KNIT.yarnNameRequired)), color: optionalText, batch: optionalText });
}

function readYarnNumbers(formData: FormData, say: Say) {
  const skeins = readWhole(formData.get("skeins"), 1, MAX_SKEINS);
  if (skeins === undefined) return { ok: false as const, error: say(KNIT.skeinsInvalid) };
  const pricePerSkein = readOre(formData.get("pricePerSkein"));
  if (pricePerSkein === undefined) return { ok: false as const, error: say(KNIT.priceInvalid) };
  return { ok: true as const, skeins: skeins ?? 1, pricePerSkein };
}

export async function addKnitYarn(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const db = ownDb(user.id);
  const project = await db.knitProject.findUnique({ where: { id: String(formData.get("projectId")) }, select: { id: true } });
  if (!project) return fail(say(KNIT.projectGone));
  const form = readForm(yarnSchema(say), formData, user.homeLanguage);
  if (!form.ok) return fail(form.error);
  const numbers = readYarnNumbers(formData, say);
  if (!numbers.ok) return fail(numbers.error);

  await db.knitYarn.create({
    data: { ownerId: user.id, projectId: project.id, ...form.fields, skeins: numbers.skeins, pricePerSkein: numbers.pricePerSkein },
  });
  refreshKnitting(project.id);
  return ok();
}

export async function updateKnitYarn(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const db = ownDb(user.id);
  const yarn = await db.knitYarn.findUnique({ where: { id: String(formData.get("id")) } });
  if (!yarn) return fail(say(KNIT.yarnGone));
  const form = readForm(yarnSchema(say), formData, user.homeLanguage);
  if (!form.ok) return fail(form.error);
  const numbers = readYarnNumbers(formData, say);
  if (!numbers.ok) return fail(numbers.error);

  await db.knitYarn.update({
    where: { id: yarn.id },
    data: { ...form.fields, skeins: numbers.skeins, pricePerSkein: numbers.pricePerSkein },
  });
  refreshKnitting(yarn.projectId);
  return ok();
}

export async function deleteKnitYarn(formData: FormData) {
  const user = await requireHomeUser();
  const db = ownDb(user.id);
  const yarn = await db.knitYarn.findUnique({ where: { id: String(formData.get("id")) } });
  if (!yarn) return;
  await db.knitYarn.delete({ where: { id: yarn.id } });
  refreshKnitting(yarn.projectId);
}

function costSchema(say: Say) {
  return z.object({ name: requiredText(say(KNIT.costNameRequired)) });
}

/** A cost's amount: required, unlike a yarn's price, because a thing with no price is not a cost. */
function readCostAmount(formData: FormData, say: Say) {
  const amount = readOre(formData.get("amount"));
  if (amount === undefined || amount === null) return { ok: false as const, error: say(KNIT.costAmountInvalid) };
  return { ok: true as const, amount };
}

export async function addKnitCost(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const db = ownDb(user.id);
  const project = await db.knitProject.findUnique({ where: { id: String(formData.get("projectId")) }, select: { id: true } });
  if (!project) return fail(say(KNIT.projectGone));
  const form = readForm(costSchema(say), formData, user.homeLanguage);
  if (!form.ok) return fail(form.error);
  const amount = readCostAmount(formData, say);
  if (!amount.ok) return fail(amount.error);

  await db.knitCost.create({ data: { ownerId: user.id, projectId: project.id, name: form.fields.name, amount: amount.amount } });
  refreshKnitting(project.id);
  return ok();
}

export async function updateKnitCost(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const db = ownDb(user.id);
  const cost = await db.knitCost.findUnique({ where: { id: String(formData.get("id")) } });
  if (!cost) return fail(say(KNIT.costGone));
  const form = readForm(costSchema(say), formData, user.homeLanguage);
  if (!form.ok) return fail(form.error);
  const amount = readCostAmount(formData, say);
  if (!amount.ok) return fail(amount.error);

  await db.knitCost.update({ where: { id: cost.id }, data: { name: form.fields.name, amount: amount.amount } });
  refreshKnitting(cost.projectId);
  return ok();
}

export async function deleteKnitCost(formData: FormData) {
  const user = await requireHomeUser();
  const db = ownDb(user.id);
  const cost = await db.knitCost.findUnique({ where: { id: String(formData.get("id")) } });
  if (!cost) return;
  await db.knitCost.delete({ where: { id: cost.id } });
  refreshKnitting(cost.projectId);
}

function counterSchema(say: Say) {
  return z.object({ name: requiredText(say(KNIT.counterNameRequired)) });
}

export async function addKnitCounter(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const db = ownDb(user.id);
  const project = await db.knitProject.findUnique({ where: { id: String(formData.get("projectId")) }, select: { id: true } });
  if (!project) return fail(say(KNIT.projectGone));
  const form = readForm(counterSchema(say), formData, user.homeLanguage);
  if (!form.ok) return fail(form.error);
  const target = readWhole(formData.get("target"), 1, MAX_COUNT);
  if (target === undefined) return fail(say(KNIT.targetInvalid));

  await db.knitCounter.create({ data: { ownerId: user.id, projectId: project.id, name: form.fields.name, target } });
  refreshKnitting(project.id);
  return ok();
}

export async function updateKnitCounter(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const db = ownDb(user.id);
  const counter = await db.knitCounter.findUnique({ where: { id: String(formData.get("id")) } });
  if (!counter) return fail(say(KNIT.counterGone));
  const form = readForm(counterSchema(say), formData, user.homeLanguage);
  if (!form.ok) return fail(form.error);
  const target = readWhole(formData.get("target"), 1, MAX_COUNT);
  if (target === undefined) return fail(say(KNIT.targetInvalid));

  await db.knitCounter.update({ where: { id: counter.id }, data: { name: form.fields.name, target } });
  refreshKnitting(counter.projectId);
  return ok();
}

export async function deleteKnitCounter(formData: FormData) {
  const user = await requireHomeUser();
  const db = ownDb(user.id);
  const counter = await db.knitCounter.findUnique({ where: { id: String(formData.get("id")) } });
  if (!counter) return;
  await db.knitCounter.delete({ where: { id: counter.id } });
  refreshKnitting(counter.projectId);
}

/**
 * Sets a counter to the number the screen shows. It carries the count to land on, never
 * "one more", so a press sent twice — a retry, a double send — leaves the counter where
 * the thumb meant rather than one further on. `at` is when the thumb pressed, by the
 * phone's clock (`pressedAt` holds it to the plausible), and a press that moved the count
 * is logged at that moment. Answers whether it was written, so the counter can keep trying.
 */
export async function setKnitCount(counterId: string, count: number, at?: number): Promise<boolean> {
  const user = await requireHomeUser();
  const db = ownDb(user.id);
  const counter = await db.knitCounter.findUnique({ where: { id: counterId }, select: { id: true, projectId: true, count: true } });
  if (!counter) return false;
  const next = clampCount(count);
  if (next !== counter.count) {
    await db.knitCounter.update({ where: { id: counter.id }, data: { count: next } });
    await db.knitCountLog.create({ data: { ownerId: user.id, counterId: counter.id, count: next, at: pressedAt(at) } });
  }
  // The project page keeps a copy in the browser's router cache; without this, closing
  // the counter (or the phone's back) lands on the count as it was before counting.
  revalidatePath(`/knitting/${counter.projectId}`);
  revalidatePath("/knitting");
  revalidatePath("/dashboard");
  return true;
}

function readNeedle(formData: FormData, say: Say) {
  const size = readNeedleSize(formData.get("size"));
  if (size === undefined) return { ok: false as const, error: say(KNIT.needleSizeInvalid) };
  const lengthCm = readWhole(formData.get("lengthCm"), 1, MAX_NEEDLE_LENGTH_CM);
  if (lengthCm === undefined) return { ok: false as const, error: say(KNIT.needleLengthInvalid) };
  return { ok: true as const, size, lengthCm, kind: readNeedleKind(formData.get("kind")) };
}

/**
 * The other projects a needle is also on in the same days, named for the note an add or
 * an edit answers with — the warning has to arrive at the moment of planning, not only
 * on the next visit to the page.
 */
async function clashNote(ownerId: string, needleId: string, language: HomeLanguage) {
  const projects = await ownDb(ownerId).knitProject.findMany({
    select: { id: true, name: true, startedOn: true, finishedOn: true, needles: { select: { id: true, size: true, kind: true, lengthCm: true } } },
  });
  const others = needleClashes(projects).get(needleId);
  if (!others) return undefined;
  return sayIn(language)(KNIT.needleClashNote, { names: namesInWords(others.map((other) => other.name), language) });
}

export async function addKnitNeedle(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const db = ownDb(user.id);
  const project = await db.knitProject.findUnique({ where: { id: String(formData.get("projectId")) }, select: { id: true } });
  if (!project) return fail(say(KNIT.projectGone));
  const needle = readNeedle(formData, say);
  if (!needle.ok) return fail(needle.error);

  const created = await db.knitNeedle.create({
    data: { ownerId: user.id, projectId: project.id, size: needle.size, kind: needle.kind ?? "CIRCULAR", lengthCm: needle.lengthCm },
  });
  refreshKnitting(project.id);
  return ok(await clashNote(user.id, created.id, user.homeLanguage));
}

export async function updateKnitNeedle(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const db = ownDb(user.id);
  const existing = await db.knitNeedle.findUnique({ where: { id: String(formData.get("id")) } });
  if (!existing) return fail(say(KNIT.needleGone));
  const needle = readNeedle(formData, say);
  if (!needle.ok) return fail(needle.error);

  await db.knitNeedle.update({
    where: { id: existing.id },
    data: { size: needle.size, lengthCm: needle.lengthCm, ...(needle.kind ? { kind: needle.kind } : {}) },
  });
  refreshKnitting(existing.projectId);
  return ok(await clashNote(user.id, existing.id, user.homeLanguage));
}

export async function deleteKnitNeedle(formData: FormData) {
  const user = await requireHomeUser();
  const db = ownDb(user.id);
  const needle = await db.knitNeedle.findUnique({ where: { id: String(formData.get("id")) } });
  if (!needle) return;
  await db.knitNeedle.delete({ where: { id: needle.id } });
  refreshKnitting(needle.projectId);
}

/**
 * Every needle on a project one size up or down — for a knitter whose gauge is not the
 * pattern's, which moves them all together. A plain `(formData)`: it acts on an id and a
 * direction, with nothing typed to report on.
 */
export async function shiftKnitNeedles(formData: FormData) {
  const user = await requireHomeUser();
  const db = ownDb(user.id);
  const direction = formData.get("direction") === "1" ? 1 : formData.get("direction") === "-1" ? -1 : null;
  if (!direction) return;
  const project = await db.knitProject.findUnique({
    where: { id: String(formData.get("projectId")) },
    select: { id: true, needles: { select: { id: true, size: true } } },
  });
  if (!project) return;
  await db.$transaction(
    project.needles.map((needle) =>
      db.knitNeedle.update({ where: { id: needle.id }, data: { size: shiftNeedleSize(needle.size, direction) } }),
    ),
  );
  refreshKnitting(project.id);
}
