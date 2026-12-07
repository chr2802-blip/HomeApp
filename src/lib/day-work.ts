import type { Prisma } from "@prisma/client";
import { homeDb } from "./home-db";
import { UNFINISHED } from "./tasks";
import { dayStartInstant, shiftDay, todayInZone } from "./time";

/**
 * What the household's day is carrying, and how much of it is behind them — the
 * dashboard's ring.
 *
 * `done + outstanding` is today's work, and **every task falls on exactly one side**. A
 * recurring task is never finished, so "completed today" and "still owed" are not
 * opposites the way they are for a one-off: a job done this morning and due again this
 * evening is not behind anybody yet. So being owed wins — a task due again before the
 * day is out is today's work still; a task done today and not due again until tomorrow
 * or later is done.
 *
 * It was the week's ring until 2026-12, by the household's choice: a week's worth of
 * jobs in the denominator on a Monday morning was a ring that could not be finished
 * before Sunday, and the dashboard is about today. Today's work is exactly what the
 * "Today" card lists — due by the end of the day, overdue included — so the ring and the
 * rows under it count the same tasks.
 */
export type DayWork = {
  /** Tasks dealt with today and not due again before it ends. */
  done: number;
  /** Tasks due before the day is out and not done — including everything overdue. */
  outstanding: number;
};

/**
 * Everything the household still owes today. The bound is the start of tomorrow on the
 * household's clock: one instant, exclusive, with no last-millisecond arithmetic.
 */
function owedToday(now: Date): Prisma.TaskWhereInput {
  return {
    nextDueAt: { lt: dayStartInstant(shiftDay(todayInZone(now), 1)) },
    ...UNFINISHED,
  };
}

/** Takes the clock as an argument so a test can say "this morning" and mean it. */
export async function dayWorkload(homeId: string, now: Date = new Date()): Promise<DayWork> {
  const owed = owedToday(now);
  const since = dayStartInstant(todayInZone(now));
  const db = homeDb(homeId);

  const [outstanding, done] = await Promise.all([
    db.task.count({ where: owed }),
    // Completed since midnight and not owed again before the day is out. Whoever did it:
    // this is the household's own rhythm, not a personal scoreboard.
    db.task.count({ where: { lastCompletedAt: { gte: since }, NOT: owed } }),
  ]);

  return { done, outstanding };
}
