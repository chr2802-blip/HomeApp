"use server";

import { revalidatePath } from "next/cache";
import type { BabySex } from "@prisma/client";
import { requireHomeUser } from "@/lib/auth";
import { homeDb } from "@/lib/home-db";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { sayIn } from "@/lib/copy/say";
import { GROWTH, MILESTONES } from "@/lib/copy/baby";
import { todayInZone } from "@/lib/time";
import { announceBabyChanged } from "@/lib/realtime";
import { isDay } from "@/lib/baby-milestones";
import { GROWTH_MEASURES, GROWTH_UNIT, readMeasure, type GrowthMeasure } from "@/lib/baby-growth";

/**
 * A baby's measurements: writing one down, correcting it, taking it off the chart — and
 * saying boy or girl, which the curves need.
 *
 * Everybody's, like the rest of the baby log: no admin check, the home from the session,
 * every query through `homeDb`.
 */

function refresh(homeId: string) {
  revalidatePath("/baby", "layout");
  announceBabyChanged(homeId);
}

async function homeBaby(homeId: string) {
  return homeDb(homeId).baby.findFirst({ orderBy: { createdAt: "asc" } });
}

const BAD = { weight: GROWTH.badWeight, length: GROWTH.badLength, head: GROWTH.badHead } as const satisfies Record<GrowthMeasure, unknown>;

/**
 * Reads the day and the three fields. A day is a real one, not still to come and not
 * before the birthday; each field is empty or a number in its range; and at least one
 * was measured, because a row of nothing would be a point on no chart.
 */
async function readGrowth(formData: FormData, homeId: string, language: Parameters<typeof sayIn>[0]) {
  const say = sayIn(language);
  const date = String(formData.get("date") ?? "").trim();
  if (!isDay(date)) return { ok: false as const, error: say(MILESTONES.badDay) };
  if (date > todayInZone()) return { ok: false as const, error: say(MILESTONES.notYet) };
  const baby = await homeBaby(homeId);
  if (!baby) return { ok: false as const, error: say(MILESTONES.badDay) };
  if (baby.bornOn && date < baby.bornOn) return { ok: false as const, error: say(MILESTONES.beforeBirth) };
  const values = {} as Record<(typeof GROWTH_UNIT)[GrowthMeasure]["column"], number | null>;
  for (const measure of GROWTH_MEASURES) {
    const read = readMeasure(measure, String(formData.get(measure) ?? ""));
    if (read === "bad") return { ok: false as const, error: say(BAD[measure]) };
    values[GROWTH_UNIT[measure].column] = read;
  }
  if (Object.values(values).every((value) => value === null)) {
    return { ok: false as const, error: say(GROWTH.nothingMeasured) };
  }
  return { ok: true as const, baby, date, values };
}

export async function createGrowth(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const read = await readGrowth(formData, user.homeId, user.homeLanguage);
  if (!read.ok) return fail(read.error);
  await homeDb(user.homeId).babyGrowth.create({
    data: { homeId: user.homeId, babyId: read.baby.id, date: read.date, ...read.values, createdById: user.id },
  });
  refresh(user.homeId);
  return ok();
}

export async function updateGrowth(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const db = homeDb(user.homeId);
  const id = String(formData.get("growthId") ?? "");
  const existing = id ? await db.babyGrowth.findUnique({ where: { id }, select: { id: true } }) : null;
  if (!existing) return fail(sayIn(user.homeLanguage)(MILESTONES.badDay));
  const read = await readGrowth(formData, user.homeId, user.homeLanguage);
  if (!read.ok) return fail(read.error);
  await db.babyGrowth.update({ where: { id }, data: { date: read.date, ...read.values } });
  refresh(user.homeId);
  return ok();
}

export async function deleteGrowth(formData: FormData): Promise<void> {
  const user = await requireHomeUser();
  const id = String(formData.get("growthId") ?? "");
  if (!id) return;
  await homeDb(user.homeId).babyGrowth.deleteMany({ where: { id } });
  refresh(user.homeId);
}

const SEXES: readonly BabySex[] = ["BOY", "GIRL"];

/** Boy or girl, from the growth tab's own question; anything else is ignored. */
export async function setBabySex(formData: FormData): Promise<void> {
  const user = await requireHomeUser();
  const sex = SEXES.find((one) => one === formData.get("sex"));
  const baby = await homeBaby(user.homeId);
  if (!sex || !baby) return;
  await homeDb(user.homeId).baby.update({ where: { id: baby.id }, data: { sex } });
  refresh(user.homeId);
}
