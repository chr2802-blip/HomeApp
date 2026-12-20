import { prisma } from "./prisma";
import { shiftDay } from "./time";
import type { BalanceTask } from "./task-balance";

/**
 * The household's holiday (`Home.homeAgainOn`): away until a day, and then, for a few
 * days, just back.
 *
 * **One date answers both questions.** Before the day the home is away — the reminder
 * job skips it and the dashboard leaves its due tasks out. From the day, for
 * `HOMECOMING_DAYS`, it is just back, and `spreadAfterHoliday` offers to put the jobs
 * that fell due meanwhile on the days ahead rather than all on the first one. After
 * that the stored date is simply in the past and means nothing. A flag beside the date
 * would be a second answer to "are we away", and the one nobody remembered to switch off
 * is the one that silences the household's reminders for ever.
 *
 * **Nothing about a task is changed by a holiday.** Its jobs are hidden, not moved; the
 * only thing that moves one is a press on the homecoming offer, through the same
 * `shiftTasksDue` the analysis uses.
 */

/** How long after coming home the offer to spread the jobs stands, unless dismissed. */
export const HOMECOMING_DAYS = 7;
/** How far ahead the homecoming spreads the jobs that fell due: the first week back. */
export const SPREAD_DAYS = 7;
/** The furthest ahead a holiday can be booked to end: a year. */
export const MAX_HOLIDAY_DAYS = 365;

export type Holiday =
  | { kind: "away"; homeAgainOn: string }
  | { kind: "back"; homeAgainOn: string }
  | null;

/** What a stored `homeAgainOn` means on the household's day `today` ("yyyy-MM-dd"). */
export function holidayState(homeAgainOn: string | null, today: string): Holiday {
  if (!homeAgainOn) return null;
  if (today < homeAgainOn) return { kind: "away", homeAgainOn };
  if (today < shiftDay(homeAgainOn, HOMECOMING_DAYS)) return { kind: "back", homeAgainOn };
  return null;
}

/** The holiday of one home, today. `Home` is the home itself, so there is no `homeDb` to ask. */
export async function holidayOf(homeId: string, today: string): Promise<Holiday> {
  const home = await prisma.home.findUnique({ where: { id: homeId }, select: { homeAgainOn: true } });
  return holidayState(home?.homeAgainOn ?? null, today);
}

/**
 * The `where` the reminder job adds so a home on holiday hears nothing: a home with no
 * holiday, or one already home again.
 */
export function notAwayOn(today: string) {
  return { OR: [{ homeAgainOn: null }, { homeAgainOn: { lte: today } }] };
}

export type Spread = { taskId: string; title: string; fromDay: string; toDay: string };

/**
 * Where each recurring job that is overdue on coming home is best done: one at a time,
 * the longest overdue first, each on the least busy day of the first `SPREAD_DAYS` —
 * counting what is already due on them, and the jobs placed before it. A tie takes the
 * earlier day. A job is never put further off than one day short of its own interval,
 * so a weekly job is not met again before it is done; a daily one is today.
 *
 * One-offs are left where they are: a one-off is a particular errand, not a rhythm, and
 * `shiftTasksDue` does not move them either.
 */
export function spreadAfterHoliday(tasks: BalanceTask[], today: string, length = SPREAD_DAYS): Spread[] {
  const days = Array.from({ length }, (_, index) => shiftDay(today, index));
  const load = new Array<number>(length).fill(0);
  for (const task of tasks) {
    if (task.dueDay < today) continue;
    const start = days.indexOf(task.dueDay);
    if (start < 0) continue;
    for (let index = start; index < length; index += task.intervalDays || length) load[index]! += 1;
  }

  const overdue = tasks
    .filter((task) => task.intervalDays && task.dueDay < today)
    .sort((a, b) => (a.dueDay < b.dueDay ? -1 : a.dueDay > b.dueDay ? 1 : a.title < b.title ? -1 : 1));

  return overdue.map((task) => {
    const reach = Math.min(length, task.intervalDays!);
    let best = 0;
    for (let index = 1; index < reach; index++) if (load[index]! < load[best]!) best = index;
    for (let index = best; index < length; index += task.intervalDays!) load[index]! += 1;
    return { taskId: task.id, title: task.title, fromDay: task.dueDay, toDay: days[best]! };
  });
}
