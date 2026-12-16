"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireHomeUser } from "@/lib/auth";
import { ownDb } from "@/lib/own-db";
import { readForm, requiredText } from "@/lib/form";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { checkRateLimit, recordFailedAttempt } from "@/lib/rate-limit";
import { sayIn } from "@/lib/copy/say";
import { KNIT_PATTERN } from "@/lib/copy/knitting";
import { MAX_PATTERN_BYTES, formatBytes, partCountFor, readMark, readPatternYarns, type PatternYarn } from "@/lib/knit-pattern";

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

  const limit = await checkRateLimit("knit-pattern", user.id);
  if (!limit.allowed) return { ok: false, error: say(KNIT_PATTERN.tooMany, { minutes: limit.retryAfterMinutes }) };
  await recordFailedAttempt("knit-pattern", user.id);

  // A pattern somebody gave up on halfway (the phone put down, the signal lost) is
  // taken away with its parts the next time they start one.
  await db.knitPattern.deleteMany({ where: { complete: false, createdAt: { lt: new Date(Date.now() - UNFINISHED_MS) } } });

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
    await db.knitProject.updateMany({
      where: { id: projectId },
      data: { patternId: pattern.id, markPage: null, markY: null },
    });
  }
  refreshPatterns(projectId);
  return ok();
}

/** Replaces a pattern's yarn rows with these, in this order. */
async function writeYarns(ownerId: string, patternId: string, yarns: PatternYarn[]) {
  const db = ownDb(ownerId);
  await db.knitPatternYarn.deleteMany({ where: { patternId } });
  for (const [position, yarn] of yarns.entries()) {
    await db.knitPatternYarn.create({ data: { ownerId, patternId, name: yarn.name, amount: yarn.amount, position } });
  }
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
  if (raw) {
    const pattern = await db.knitPattern.findUnique({ where: { id: raw }, select: { id: true, complete: true } });
    if (!pattern?.complete) return fail(say(KNIT_PATTERN.gone));
    patternId = pattern.id;
  }
  if (patternId !== project.patternId) {
    await db.knitProject.update({ where: { id: project.id }, data: { patternId, markPage: null, markY: null } });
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
