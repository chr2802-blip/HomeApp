"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireHomeUser } from "@/lib/auth";
import { homeDb } from "@/lib/home-db";
import { readForm, requiredText } from "@/lib/form";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { sayIn } from "@/lib/copy/say";
import { MILESTONES } from "@/lib/copy/baby";
import { todayInZone } from "@/lib/time";
import { announceBabyChanged } from "@/lib/realtime";
import { discardPhoto, discardReplaced, readPhotoChoice } from "@/lib/photos";
import {
  MAX_MILESTONE_NOTE_LENGTH,
  MAX_MILESTONE_TITLE_LENGTH,
  isDay,
  readMilestoneBig,
  readMilestoneEmoji,
} from "@/lib/baby-milestones";

/**
 * A baby's milestones: writing one down, correcting it, taking it off the timeline.
 *
 * Everybody's, like the rest of the baby log: there is no admin check. The home comes
 * from the session and every query goes through `homeDb`, so an id from another home is
 * simply not found.
 */

/** The timeline lives on `/baby`, and the dashboard reads "a year ago today" from it. */
function refresh(homeId: string) {
  revalidatePath("/baby", "layout");
  revalidatePath("/dashboard");
  announceBabyChanged(homeId);
}

async function homeBaby(homeId: string) {
  return homeDb(homeId).baby.findFirst({ orderBy: { createdAt: "asc" } });
}

const schemaFor = (language: Parameters<typeof sayIn>[0]) => {
  const say = sayIn(language);
  return z.object({
    title: requiredText(say(MILESTONES.titleRequired), MAX_MILESTONE_TITLE_LENGTH),
    date: z.string().trim(),
    note: z.string().optional(),
  });
};

/**
 * Reads and checks the fields both writes share. A day is a real calendar day, not one
 * still to come on the household's clock, and not before the birthday where it is known.
 */
async function readMilestone(formData: FormData, homeId: string, language: Parameters<typeof sayIn>[0]) {
  const say = sayIn(language);
  const form = readForm(schemaFor(language), formData, language);
  if (!form.ok) return { ok: false as const, error: form.error };
  const { title, date } = form.fields;
  if (!isDay(date)) return { ok: false as const, error: say(MILESTONES.badDay) };
  if (date > todayInZone()) return { ok: false as const, error: say(MILESTONES.notYet) };
  const baby = await homeBaby(homeId);
  if (!baby) return { ok: false as const, error: say(MILESTONES.badDay) };
  if (baby.bornOn && date < baby.bornOn) return { ok: false as const, error: say(MILESTONES.beforeBirth) };
  const photo = await readPhotoChoice(formData, homeId, language);
  if (!photo.ok) return { ok: false as const, error: photo.error };
  const note = (form.fields.note ?? "").trim().slice(0, MAX_MILESTONE_NOTE_LENGTH) || null;
  return { ok: true as const, baby, title, date, note, emoji: readMilestoneEmoji(formData), big: readMilestoneBig(formData), photoId: photo.photoId };
}

export async function createMilestone(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const read = await readMilestone(formData, user.homeId, user.homeLanguage);
  if (!read.ok) return fail(read.error);
  await homeDb(user.homeId).babyMilestone.create({
    data: {
      homeId: user.homeId,
      babyId: read.baby.id,
      date: read.date,
      title: read.title,
      note: read.note,
      emoji: read.emoji ?? null,
      photoId: read.photoId ?? null,
      big: read.big ?? false,
      createdById: user.id,
    },
  });
  refresh(user.homeId);
  return ok();
}

export async function updateMilestone(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const db = homeDb(user.homeId);
  const id = String(formData.get("milestoneId") ?? "");
  const existing = id ? await db.babyMilestone.findUnique({ where: { id } }) : null;
  if (!existing) return fail(sayIn(user.homeLanguage)(MILESTONES.badDay));
  const read = await readMilestone(formData, user.homeId, user.homeLanguage);
  if (!read.ok) return fail(read.error);
  await db.babyMilestone.update({
    where: { id },
    data: {
      date: read.date,
      title: read.title,
      note: read.note,
      ...(read.emoji !== undefined && { emoji: read.emoji }),
      ...(read.photoId !== undefined && { photoId: read.photoId }),
      ...(read.big !== undefined && { big: read.big }),
    },
  });
  await discardReplaced(user.homeId, existing.photoId, read.photoId);
  refresh(user.homeId);
  return ok();
}

/** The three dots' "make it a big one" and back: says what it should end up as, never "flip". */
export async function setMilestoneBig(formData: FormData): Promise<void> {
  const user = await requireHomeUser();
  const id = String(formData.get("milestoneId") ?? "");
  const big = readMilestoneBig(formData);
  if (!id || big === undefined) return;
  await homeDb(user.homeId).babyMilestone.updateMany({ where: { id }, data: { big } });
  refresh(user.homeId);
}

export async function deleteMilestone(formData: FormData): Promise<void> {
  const user = await requireHomeUser();
  const id = String(formData.get("milestoneId") ?? "");
  if (!id) return;
  const db = homeDb(user.homeId);
  const existing = await db.babyMilestone.findUnique({ where: { id }, select: { photoId: true } });
  if (!existing) return;
  await db.babyMilestone.deleteMany({ where: { id } });
  await discardPhoto(user.homeId, existing.photoId);
  refresh(user.homeId);
}
