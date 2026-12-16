"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireHomeUser } from "@/lib/auth";
import { ownDb } from "@/lib/own-db";
import { optionalText, readForm, requiredText } from "@/lib/form";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { sayIn, type Say } from "@/lib/copy/say";
import { KNIT, KNIT_STASH } from "@/lib/copy/knitting";
import { MAX_SKEINS, readOre, readWhole } from "@/lib/knitting";

/**
 * The yarn a person keeps at home. Theirs, not the home's, so every query goes through
 * `ownDb(user.id)` and another person's id is simply not found.
 */

/** A skein's weight or length from the band: a whole number, or nothing said. */
const MAX_BAND = 100_000;

function stashSchema(say: Say) {
  return z.object({
    name: requiredText(say(KNIT.yarnNameRequired)),
    color: optionalText,
    batch: optionalText,
    notes: optionalText,
  });
}

function readStashNumbers(formData: FormData, say: Say) {
  const skeins = readWhole(formData.get("skeins"), 0, MAX_SKEINS);
  if (skeins === undefined) return { ok: false as const, error: say(KNIT_STASH.skeinsInvalid) };
  // A remnant weighed in grams, beside the whole skeins; 0 is the same as none.
  const restGrams = readWhole(formData.get("restGrams"), 0, MAX_BAND);
  if (restGrams === undefined) return { ok: false as const, error: say(KNIT_STASH.numberInvalid) };
  const gramsPerSkein = readWhole(formData.get("gramsPerSkein"), 1, MAX_BAND);
  const metersPerSkein = readWhole(formData.get("metersPerSkein"), 1, MAX_BAND);
  if (gramsPerSkein === undefined || metersPerSkein === undefined) return { ok: false as const, error: say(KNIT_STASH.numberInvalid) };
  const pricePerSkein = readOre(formData.get("pricePerSkein"));
  if (pricePerSkein === undefined) return { ok: false as const, error: say(KNIT.priceInvalid) };
  return { ok: true as const, values: { skeins: skeins ?? 1, restGrams: restGrams || null, gramsPerSkein, metersPerSkein, pricePerSkein } };
}

function refreshStash() {
  revalidatePath("/yarn");
}

export async function addStashYarn(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const form = readForm(stashSchema(say), formData, user.homeLanguage);
  if (!form.ok) return fail(form.error);
  const numbers = readStashNumbers(formData, say);
  if (!numbers.ok) return fail(numbers.error);
  await ownDb(user.id).knitStashYarn.create({ data: { ownerId: user.id, ...form.fields, ...numbers.values } });
  refreshStash();
  return ok();
}

export async function updateStashYarn(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const db = ownDb(user.id);
  const yarn = await db.knitStashYarn.findUnique({ where: { id: String(formData.get("id")) } });
  if (!yarn) return fail(say(KNIT_STASH.gone));
  const form = readForm(stashSchema(say), formData, user.homeLanguage);
  if (!form.ok) return fail(form.error);
  const numbers = readStashNumbers(formData, say);
  if (!numbers.ok) return fail(numbers.error);
  await db.knitStashYarn.update({ where: { id: yarn.id }, data: { ...form.fields, ...numbers.values } });
  refreshStash();
  return ok();
}

/**
 * The skeins left, set to a number rather than moved by one, so a double tap or a retry
 * lands where the thumb meant — like the pantry's stepper. Zero is "used up", and kept.
 */
export async function setStashSkeins(id: string, skeins: number): Promise<boolean> {
  const user = await requireHomeUser();
  const db = ownDb(user.id);
  const yarn = await db.knitStashYarn.findUnique({ where: { id }, select: { id: true } });
  if (!yarn || !Number.isInteger(skeins)) return false;
  await db.knitStashYarn.update({ where: { id: yarn.id }, data: { skeins: Math.min(MAX_SKEINS, Math.max(0, skeins)) } });
  refreshStash();
  return true;
}

export async function deleteStashYarn(formData: FormData) {
  const user = await requireHomeUser();
  const db = ownDb(user.id);
  const yarn = await db.knitStashYarn.findUnique({ where: { id: String(formData.get("id")) } });
  if (!yarn) return;
  await db.knitStashYarn.delete({ where: { id: yarn.id } });
  refreshStash();
}
