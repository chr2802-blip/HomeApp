"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireHomeUser } from "@/lib/auth";
import { canAdministerCurrentHome } from "@/lib/access";
import { dueAtOn, shiftDay, todayInZone } from "@/lib/time";
import { MAX_HOLIDAY_DAYS, holidayState } from "@/lib/holiday";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { sayIn } from "@/lib/copy/say";
import { HOLIDAY } from "@/lib/copy/holiday";

/*
 * The household's holiday (`Home.homeAgainOn`, `src/lib/holiday.ts`). Starting and ending
 * one is the home's admins', asked of the home on screen (`canAdministerCurrentHome`) like
 * the rest of the household's settings: it silences everybody's reminders, not only the
 * presser's. Saying "no thanks" to the homecoming offer is anybody's — it changes no task.
 *
 * `Home` is the home itself and carries no `homeId`, so it is written with `prisma`,
 * always by the session's own home id.
 */

async function adminUser() {
  const user = await requireHomeUser();
  if (!canAdministerCurrentHome(user)) redirect("/dashboard");
  return user;
}

function refreshHolidayViews() {
  revalidatePath("/tasks", "layout");
  revalidatePath("/dashboard");
}

/** Away until the day chosen, which has to come after today and within a year. */
export async function startHoliday(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await adminUser();
  const say = sayIn(user.homeLanguage);
  const day = String(formData.get("homeAgainOn") ?? "");
  const today = todayInZone();
  if (!dueAtOn(day) || day <= today) return fail(say(HOLIDAY.dateInvalid));
  if (day > shiftDay(today, MAX_HOLIDAY_DAYS)) return fail(say(HOLIDAY.tooFar));

  await prisma.home.update({ where: { id: user.homeId }, data: { homeAgainOn: day } });
  refreshHolidayViews();
  return ok();
}

/**
 * Home early: the holiday ends today, which is the day of coming home — so the
 * homecoming offer follows at once, exactly as it would have on the day booked.
 */
export async function endHoliday() {
  const user = await adminUser();
  const today = todayInZone();
  const home = await prisma.home.findUnique({ where: { id: user.homeId }, select: { homeAgainOn: true } });
  if (holidayState(home?.homeAgainOn ?? null, today)?.kind !== "away") return;

  await prisma.home.update({ where: { id: user.homeId }, data: { homeAgainOn: today } });
  refreshHolidayViews();
}

/**
 * "No thanks" to spreading the jobs: the holiday is forgotten, and the jobs stay due when
 * they were. Only a holiday already over is forgotten, so a press from a page left open
 * since the last holiday cannot cancel the next one.
 */
export async function dismissHomecoming() {
  const user = await requireHomeUser();
  const home = await prisma.home.findUnique({ where: { id: user.homeId }, select: { homeAgainOn: true } });
  if (holidayState(home?.homeAgainOn ?? null, todayInZone())?.kind !== "back") return;

  await prisma.home.update({ where: { id: user.homeId }, data: { homeAgainOn: null } });
  refreshHolidayViews();
}
