"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireHomeUser } from "@/lib/auth";
import { ownDb } from "@/lib/own-db";
import { readForm, requiredText } from "@/lib/form";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { takeAttempt } from "@/lib/rate-limit";
import { sayIn } from "@/lib/copy/say";
import { KNIT_PATTERN } from "@/lib/copy/knitting";
import { clampIndex, readKnitReading, stepCount, type KnitReading } from "@/lib/knit-reading";
import { fillProjectNeedles } from "@/lib/knit-pattern-needles";
import { MAX_PATTERNS_BYTES, MAX_PATTERN_BYTES, formatBytes, partCountFor, readMark, readPatternYarns, type PatternYarn } from "@/lib/knit-pattern";

/**
 * A person's knitting patterns, kept as PDFs. The bytes arrive in parts through
 * `/api/knit-patterns/<id>/<part>`; these actions open a pattern, close it once every
 * part is in, and keep its name, its projects and the knitter's mark.
 */

/** A pattern started and never finished is swept once it is this old. */
const UNFINISHED_MS = 60 * 60 * 1000;

function refreshPatterns(projectId?: string | null) {
  revalidatePath("/patterns", "layout");
  revalidatePath("/knitting");
  if (projectId) revalidatePath(`/knitting/${projectId}`, "layout");
}

export type StartedPattern = { ok: true; id: string; partCount: number } | { ok: false; error: string };

/**
 * Opens a pattern for its parts to be sent into. Nothing reads it until
 * `finishKnitPattern` has counted them all.
 */
export async function startKnitPattern(input: {
  name: string;
  fileName: string;
  size: number;
  yarns?: PatternYarn[];
}): Promise<StartedPattern> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const db = ownDb(user.id);

  const name = String(input.name ?? "").trim().slice(0, 120);
  if (!name) return { ok: false, error: say(KNIT_PATTERN.nameRequired) };
  const size = Number(input.size);
  if (!Number.isInteger(size) || size <= 0) return { ok: false, error: say(KNIT_PATTERN.notPdf) };
  if (size > MAX_PATTERN_BYTES) {
    return { ok: false, error: say(KNIT_PATTERN.tooBig, { max: formatBytes(MAX_PATTERN_BYTES, user.homeLanguage) }) };
  }

  const limit = await takeAttempt("knit-pattern", user.id);
  if (!limit.allowed) return { ok: false, error: say(KNIT_PATTERN.tooMany, { minutes: limit.retryAfterMinutes }) };

  // A pattern somebody gave up on halfway (the phone put down, the signal lost) is
  // taken away with its parts the next time they start one.
  await db.knitPattern.deleteMany({ where: { complete: false, createdAt: { lt: new Date(Date.now() - UNFINISHED_MS) } } });

  // By what each pattern says it will weigh, so one still on its way in is counted whole.
  const kept = await db.knitPattern.aggregate({ _sum: { size: true } });
  if ((kept._sum.size ?? 0) + size > MAX_PATTERNS_BYTES) {
    await limit.release();
    return { ok: false, error: say(KNIT_PATTERN.noRoom, { max: formatBytes(MAX_PATTERNS_BYTES, user.homeLanguage) }) };
  }

  const pattern = await db.knitPattern.create({
    data: {
      ownerId: user.id,
      name,
      fileName: String(input.fileName ?? "").slice(0, 200) || `${name}.pdf`,
      size,
      partCount: partCountFor(size),
    },
  });
  const yarns = readPatternYarns(
    (input.yarns ?? []).map((yarn) => yarn?.name),
    (input.yarns ?? []).map((yarn) => yarn?.amount),
  );
  await writeYarns(user.id, pattern.id, yarns);
  return { ok: true, id: pattern.id, partCount: pattern.partCount };
}

/**
 * Closes a pattern once every part is in — and, given a project, puts it on that
 * project. Each part was measured as it arrived, so counting them is enough.
 */
export async function finishKnitPattern(id: string, projectId?: string | null): Promise<ActionResult> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const db = ownDb(user.id);

  const pattern = await db.knitPattern.findUnique({ where: { id }, select: { id: true, partCount: true } });
  if (!pattern) return fail(say(KNIT_PATTERN.gone));
  const parts = await db.knitPatternPart.count({ where: { patternId: pattern.id } });
  if (parts !== pattern.partCount) return fail(say(KNIT_PATTERN.failed));

  await db.knitPattern.update({ where: { id: pattern.id }, data: { complete: true } });
  if (projectId) {
    // A new PDF for the project: what pointed into its old pattern's steps lets go of them.
    await db.$transaction([
      db.knitProject.updateMany({
        where: { id: projectId },
        data: { patternId: pattern.id, markPage: null, markY: null, size: null, step: null },
      }),
      db.knitCounter.updateMany({ where: { projectId, step: { not: null } }, data: { step: null } }),
      db.knitStepNote.deleteMany({ where: { projectId } }),
    ]);
  }
  refreshPatterns(projectId);
  return ok();
}

/** Replaces a pattern's yarn rows with these, in this order. */
async function writeYarns(ownerId: string, patternId: string, yarns: PatternYarn[]) {
  const db = ownDb(ownerId);
  // Together, so a write that fails halfway leaves the yarns that were there.
  await db.$transaction([
    db.knitPatternYarn.deleteMany({ where: { patternId } }),
    db.knitPatternYarn.createMany({
      data: yarns.map((yarn, position) => ({ ownerId, patternId, name: yarn.name, amount: yarn.amount, position })),
    }),
  ]);
}

/** A pattern's name and the yarns it calls for, from its edit sheet. */
export async function updateKnitPattern(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const form = readForm(z.object({ name: requiredText(say(KNIT_PATTERN.nameRequired)) }), formData, user.homeLanguage);
  if (!form.ok) return fail(form.error);
  const db = ownDb(user.id);
  const pattern = await db.knitPattern.findUnique({ where: { id: String(formData.get("id")) }, select: { id: true } });
  if (!pattern) return fail(say(KNIT_PATTERN.gone));
  await db.knitPattern.update({ where: { id: pattern.id }, data: { name: form.fields.name.slice(0, 120) } });
  await writeYarns(user.id, pattern.id, readPatternYarns(formData.getAll("yarnName"), formData.getAll("yarnAmount")));
  refreshPatterns();
  return ok();
}

export async function deleteKnitPattern(formData: FormData) {
  const user = await requireHomeUser();
  const db = ownDb(user.id);
  const pattern = await db.knitPattern.findUnique({ where: { id: String(formData.get("id")) }, select: { id: true } });
  if (!pattern) return;
  // Its parts go with it (Cascade); a project using it is left with no pattern (SetNull).
  await db.knitPattern.delete({ where: { id: pattern.id } });
  refreshPatterns();
  redirect("/patterns");
}

/**
 * Puts a kept pattern on a project, or takes it off ("" for none). A different pattern
 * is a different page to be on, so the mark starts over.
 */
export async function setKnitProjectPattern(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const db = ownDb(user.id);
  const project = await db.knitProject.findUnique({
    where: { id: String(formData.get("projectId")) },
    select: { id: true, patternId: true },
  });
  if (!project) return fail(say(KNIT_PATTERN.gone));

  const raw = String(formData.get("patternId") ?? "");
  let patternId: string | null = null;
  let reading: KnitReading | null = null;
  if (raw) {
    const pattern = await db.knitPattern.findUnique({ where: { id: raw }, select: { id: true, complete: true, reading: true } });
    if (!pattern?.complete) return fail(say(KNIT_PATTERN.gone));
    patternId = pattern.id;
    reading = readKnitReading(pattern.reading);
  }
  if (patternId !== project.patternId) {
    // The mark, the size and the step all point into the old pattern; a counter made for
    // one of its steps stays, with its count, as an ordinary counter.
    await db.$transaction([
      db.knitProject.update({
        where: { id: project.id },
        data: { patternId, markPage: null, markY: null, size: null, step: null },
      }),
      db.knitCounter.updateMany({ where: { projectId: project.id, step: { not: null } }, data: { step: null } }),
      db.knitStepNote.deleteMany({ where: { projectId: project.id } }),
    ]);
    await fillProjectNeedles(db, user.id, [project.id], reading);
  }
  refreshPatterns(project.id);
  return ok();
}

/**
 * Where the knitter has got to in the project's pattern. Sent from the reader as the mark
 * moves, so it answers only whether it was kept.
 */
export async function setKnitMark(projectId: string, page: number, y: number): Promise<boolean> {
  const user = await requireHomeUser();
  const mark = readMark(page, y);
  if (!mark) return false;
  const db = ownDb(user.id);
  const project = await db.knitProject.findUnique({ where: { id: projectId }, select: { id: true } });
  if (!project) return false;
  await db.knitProject.update({ where: { id: project.id }, data: { markPage: mark.page, markY: mark.y } });
  revalidatePath(`/knitting/${project.id}`, "layout");
  return true;
}

/** The project, its pattern's reading, and where in it the knitter is, for the step actions. */
async function stepsOf(userId: string, projectId: string) {
  const project = await ownDb(userId).knitProject.findUnique({
    where: { id: projectId },
    select: { id: true, size: true, step: true, pattern: { select: { reading: true } } },
  });
  if (!project) return null;
  const reading = readKnitReading(project.pattern?.reading);
  return reading ? { project, reading } : null;
}

/**
 * Which of the pattern's sizes the project is knitted in (an index into its sizes), or
 * null to choose later. The step stays where it is: the steps are the same for every
 * size, only their numbers differ — and so does a step counter's target, which follows.
 */
export async function setKnitSize(projectId: string, size: number | null): Promise<boolean> {
  const user = await requireHomeUser();
  const found = await stepsOf(user.id, projectId);
  if (!found) return false;
  const { project, reading } = found;
  const chosen = size === null ? null : clampIndex(size, reading.sizes.length);
  if (size !== null && chosen !== size) return false;
  const db = ownDb(user.id);
  const counters = await db.knitCounter.findMany({
    where: { projectId: project.id, step: { not: null } },
    select: { id: true, step: true },
  });
  await db.$transaction([
    db.knitProject.update({ where: { id: project.id }, data: { size: chosen } }),
    ...counters.map((counter) => {
      const step = reading.steps[counter.step ?? -1];
      const target = step ? stepCount(step, chosen, reading.sizes.length) : null;
      return db.knitCounter.update({ where: { id: counter.id }, data: { target } });
    }),
  ]);
  revalidatePath(`/knitting/${project.id}`, "layout");
  return true;
}

/** The step the knitter is on, from 0; null starts again from no step. */
export async function setKnitStep(projectId: string, step: number | null): Promise<boolean> {
  const user = await requireHomeUser();
  const found = await stepsOf(user.id, projectId);
  if (!found) return false;
  const chosen = step === null ? null : clampIndex(step, found.reading.steps.length);
  if (step !== null && chosen !== step) return false;
  await ownDb(user.id).knitProject.update({ where: { id: found.project.id }, data: { step: chosen } });
  revalidatePath(`/knitting/${found.project.id}`, "layout");
  return true;
}

/** A step note is a line or two in the margin, not a page. */
const MAX_STEP_NOTE = 1_000;

/**
 * The knitter's own note on one step of the project's pattern ("brugte 3,5 mm her").
 * Empty text takes the note off. A step past the reading is refused, so a note can only
 * point at a step there is.
 */
export async function saveKnitStepNote(projectId: string, step: number, text: string): Promise<boolean> {
  const user = await requireHomeUser();
  const found = await stepsOf(user.id, projectId);
  if (!found || clampIndex(step, found.reading.steps.length) !== step) return false;
  const db = ownDb(user.id);
  const note = text.trim().slice(0, MAX_STEP_NOTE);
  if (note) {
    await db.knitStepNote.upsert({
      where: { projectId_step: { projectId: found.project.id, step } },
      create: { ownerId: user.id, projectId: found.project.id, step, text: note },
      update: { text: note },
    });
  } else {
    await db.knitStepNote.deleteMany({ where: { projectId: found.project.id, step } });
  }
  revalidatePath(`/knitting/${found.project.id}`, "layout");
  return true;
}

/**
 * A counter for the step the knitter is on, counting to that step's number for their
 * size: the one already made for it, or a new one named after it. Answers its id, for
 * the counting screen to open on; null when the step is not a count.
 */
export async function countKnitStep(projectId: string): Promise<string | null> {
  const user = await requireHomeUser();
  const found = await stepsOf(user.id, projectId);
  if (!found || found.project.step === null) return null;
  const { project, reading } = found;
  const index = clampIndex(project.step, reading.steps.length);
  const step = index === null ? null : reading.steps[index];
  if (index === null || !step) return null;
  const target = stepCount(step, project.size, reading.sizes.length);
  if (target === null) return null;

  const say = sayIn(user.homeLanguage);
  const db = ownDb(user.id);
  const existing = await db.knitCounter.findFirst({ where: { projectId: project.id, step: index }, select: { id: true } });
  if (existing) {
    await db.knitCounter.update({ where: { id: existing.id }, data: { target } });
    revalidatePath(`/knitting/${project.id}`, "layout");
    return existing.id;
  }
  const name = say(KNIT_PATTERN.stepCounterName, { n: index + 1, section: step.section ?? say(KNIT_PATTERN.stepWord) }).slice(0, 80);
  const counter = await db.knitCounter.create({
    data: { ownerId: user.id, projectId: project.id, name, target, step: index },
    select: { id: true },
  });
  revalidatePath(`/knitting/${project.id}`, "layout");
  return counter.id;
}
