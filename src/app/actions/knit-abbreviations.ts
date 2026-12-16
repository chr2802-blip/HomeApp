"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { requireHomeUser } from "@/lib/auth";
import { ownDb } from "@/lib/own-db";
import { readForm, requiredText } from "@/lib/form";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { sayIn, type Say } from "@/lib/copy/say";
import { KNIT_ABBR } from "@/lib/copy/knitting";

/**
 * A knitter's own abbreviations, which win over the built-in glossary wherever a step
 * uses them. Theirs, through `ownDb`. The short form is stored the way the glossary
 * matches it — lower-case, single spaces — so "2 R  sm" and "2 r sm" are one entry.
 */

function abbreviationSchema(say: Say) {
  return z.object({
    short: requiredText(say(KNIT_ABBR.shortRequired), 24),
    meaning: requiredText(say(KNIT_ABBR.meaningRequired), 300),
  });
}

const normalise = (short: string) => short.trim().toLowerCase().replace(/\s+/g, " ");

function refresh() {
  // The steps explain with them on every project page and counter, so the whole tab.
  revalidatePath("/knitting", "layout");
}

const clash = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

export async function addKnitAbbreviation(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const form = readForm(abbreviationSchema(say), formData, user.homeLanguage);
  if (!form.ok) return fail(form.error);
  const short = normalise(form.fields.short);
  try {
    await ownDb(user.id).knitAbbreviation.create({ data: { ownerId: user.id, short, meaning: form.fields.meaning } });
  } catch (error) {
    if (clash(error)) return fail(say(KNIT_ABBR.taken, { short }));
    throw error;
  }
  refresh();
  return ok();
}

export async function updateKnitAbbreviation(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const db = ownDb(user.id);
  const entry = await db.knitAbbreviation.findUnique({ where: { id: String(formData.get("id")) } });
  if (!entry) return fail(say(KNIT_ABBR.gone));
  const form = readForm(abbreviationSchema(say), formData, user.homeLanguage);
  if (!form.ok) return fail(form.error);
  const short = normalise(form.fields.short);
  try {
    await db.knitAbbreviation.update({ where: { id: entry.id }, data: { short, meaning: form.fields.meaning } });
  } catch (error) {
    if (clash(error)) return fail(say(KNIT_ABBR.taken, { short }));
    throw error;
  }
  refresh();
  return ok();
}

export async function deleteKnitAbbreviation(formData: FormData) {
  const user = await requireHomeUser();
  const db = ownDb(user.id);
  const entry = await db.knitAbbreviation.findUnique({ where: { id: String(formData.get("id")) } });
  if (!entry) return;
  await db.knitAbbreviation.delete({ where: { id: entry.id } });
  refresh();
}
