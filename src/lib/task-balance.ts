import { formatDayInZone, shiftDay } from "./time";

/**
 * How evenly the household's standing jobs fall across the coming weeks, and what would
 * even them out — the analysis behind the "Analyse" button on `/tasks`.
 *
 * **Worked out, not asked of a model.** Where the jobs land is arithmetic on dates the
 * app already stores: every recurring task repeats from its `nextDueAt` every
 * `intervalDays`, so the next four weeks are known exactly. A model would be slower,
 * cost money, and could answer differently twice; this answers the same every time and
 * can say *why* ("Monday carries 6, Thursday 1").
 *
 * It takes the household's day as `today` and every task's next due date as a day, both
 * "yyyy-MM-dd" — the same machine/person split as `src/lib/time.ts` — so it is a pure
 * function and its unit test says Wednesday and means Wednesday.
 *
 * **Nothing is changed by the analysis.** Every suggestion is a button the household
 * presses (`shiftTaskDue`, `reassignTask`), and pressing one changes one task.
 */

/** How far ahead the analysis looks: four weeks, so a fortnightly job is seen twice. */
export const BALANCE_DAYS = 28;
/** How many moves it suggests at most — a short list somebody will actually go through. */
export const MAX_SHIFTS = 4;
/** The furthest a job is moved either way, in days: enough to reach any weekday. */
const MAX_SHIFT_DAYS = 3;

export type BalanceTask = {
  id: string;
  title: string;
  intervalDays: number | null;
  /** The next due date as the household's day. */
  dueDay: string;
  assigneeId: string | null;
};

export type BalanceMember = { id: string; name: string };

export type Shift = {
  taskId: string;
  title: string;
  fromDay: string;
  toDay: string;
  /** Whole days, later when positive. */
  days: number;
  intervalDays: number;
};

export type Reassign = {
  taskId: string;
  title: string;
  fromId: string;
  toId: string;
  /** How many times a week, on average, the job comes round. */
  perWeek: number;
};

export type Balance = {
  /** The days looked at, today first. */
  days: string[];
  /** Jobs per day as things stand — overdue jobs count on today, which is when they are owed. */
  before: number[];
  /** Jobs per day if every suggested move were made. */
  after: number[];
  /** Average jobs per weekday, Monday first, as things stand. */
  weekdays: number[];
  shifts: Shift[];
  /** Jobs a week per member, for members with any — the unassigned are everyone's. */
  people: { id: string; perWeek: number }[];
  reassign: Reassign | null;
};

/** Index of each day in the window, so a due day becomes a position without date maths. */
function indexer(days: string[]) {
  const position = new Map(days.map((day, index) => [day, index]));
  const last = days[days.length - 1]!;
  return (day: string) => {
    if (day < days[0]!) return 0; // overdue: owed today
    if (day > last) return null;
    return position.get(day) ?? null;
  };
}

/** Where a job lands in the window, starting at `start` and coming round every `interval` days. */
function occurrences(start: number, interval: number | null, length: number): number[] {
  if (start < 0 || start >= length) return [];
  if (!interval) return [start];
  const at: number[] = [];
  for (let index = start; index < length; index += interval) at.push(index);
  return at;
}

/** Sum of squares: with the number of jobs fixed, the smaller it is, the more even the days. */
function unevenness(load: number[]) {
  return load.reduce((sum, count) => sum + count * count, 0);
}

export function analyseBalance(
  tasks: BalanceTask[],
  members: BalanceMember[],
  today: string,
  length: number = BALANCE_DAYS,
): Balance {
  const days = Array.from({ length }, (_, index) => shiftDay(today, index));
  const at = indexer(days);

  // Beyond the window, a job simply does not appear in it.
  const placed = tasks
    .map((task) => ({ task, start: at(task.dueDay) }))
    .filter((entry): entry is { task: BalanceTask; start: number } => entry.start !== null);

  const before = new Array<number>(length).fill(0);
  for (const { task, start } of placed) {
    for (const index of occurrences(start, task.intervalDays, length)) before[index]! += 1;
  }

  /*
   * Moves, chosen greedily: each round tries every movable job at every offset and keeps
   * the one that evens the days out most. Movable is a recurring job, due today or later
   * (an overdue one wants doing, not rescheduling — that is "Not today"), that repeats
   * less often than daily. A move must keep the job in the window as often as it was, or
   * pushing a job off the end would read as an improvement it is not.
   */
  const load = [...before];
  const shifts: Shift[] = [];
  const moved = new Set<string>();
  while (shifts.length < MAX_SHIFTS) {
    let best: { entry: (typeof placed)[number]; to: number; gain: number } | null = null;
    for (const entry of placed) {
      const { task, start } = entry;
      const interval = task.intervalDays;
      if (!interval || interval < 2 || moved.has(task.id) || task.dueDay < today) continue;

      const now = occurrences(start, interval, length);
      const reach = Math.min(MAX_SHIFT_DAYS, Math.floor(interval / 2));
      for (let offset = -reach; offset <= reach; offset++) {
        const to = start + offset;
        if (offset === 0 || to < 0) continue;
        const then = occurrences(to, interval, length);
        if (then.length !== now.length) continue;

        const trial = [...load];
        for (const index of now) trial[index]! -= 1;
        for (const index of then) trial[index]! += 1;
        const gain = unevenness(load) - unevenness(trial);
        // Worth suggesting only if each moved visit lands at least two lighter on average
        // — moving a job from a day of 3 to a day of 2 is churn, not balance.
        if (gain < 2 * now.length) continue;
        if (
          !best ||
          gain > best.gain ||
          (gain === best.gain && Math.abs(to - start) < Math.abs(best.to - best.entry.start))
        ) {
          best = { entry, to, gain };
        }
      }
    }
    if (!best) break;

    const { task, start } = best.entry;
    for (const index of occurrences(start, task.intervalDays, length)) load[index]! -= 1;
    for (const index of occurrences(best.to, task.intervalDays, length)) load[index]! += 1;
    moved.add(task.id);
    shifts.push({
      taskId: task.id,
      title: task.title,
      fromDay: days[start]!,
      toDay: days[best.to]!,
      days: best.to - start,
      intervalDays: task.intervalDays!,
    });
  }

  // Monday first, averaged over however many of each weekday the window holds.
  const weekdayTotals = new Array<number>(7).fill(0);
  const weekdayCounts = new Array<number>(7).fill(0);
  days.forEach((day, index) => {
    const weekday = Number(formatDayInZone(day, "i")) - 1;
    weekdayTotals[weekday]! += before[index]!;
    weekdayCounts[weekday]! += 1;
  });
  const weekdays = weekdayTotals.map((total, weekday) =>
    weekdayCounts[weekday] ? total / weekdayCounts[weekday]! : 0,
  );

  // Jobs a week per member: what each person's name is on, over the window.
  const weeks = length / 7;
  const perTask = new Map(
    placed.map(({ task, start }) => [task.id, occurrences(start, task.intervalDays, length).length / weeks]),
  );
  const people = members.map((member) => ({
    id: member.id,
    perWeek: placed
      .filter(({ task }) => task.assigneeId === member.id)
      .reduce((sum, { task }) => sum + (perTask.get(task.id) ?? 0), 0),
  }));

  return { days, before, after: load, weekdays, shifts, people, reassign: suggestReassign(placed.map((p) => p.task), people, perTask) };
}

/**
 * One job handed from the busiest named person to the least busy, where that narrows the
 * gap between them — only when the gap is at least two jobs a week, and only between
 * people who have anything named at all or are in the home with nothing, which is the
 * case worth saying out loud. The job chosen is the one that leaves the two closest.
 */
function suggestReassign(
  tasks: BalanceTask[],
  people: { id: string; perWeek: number }[],
  perTask: Map<string, number>,
): Reassign | null {
  if (people.length < 2) return null;
  // Nobody has anything named: the household shares everything, and that is a choice.
  if (people.every((person) => person.perWeek === 0)) return null;

  const sorted = [...people].sort((a, b) => b.perWeek - a.perWeek);
  const busiest = sorted[0]!;
  const quietest = sorted[sorted.length - 1]!;
  const gap = busiest.perWeek - quietest.perWeek;
  if (gap < 2) return null;

  let best: { task: BalanceTask; perWeek: number; left: number } | null = null;
  for (const task of tasks) {
    if (task.assigneeId !== busiest.id) continue;
    const perWeek = perTask.get(task.id) ?? 0;
    if (perWeek === 0) continue;
    const left = Math.abs(busiest.perWeek - perWeek - (quietest.perWeek + perWeek));
    if (left >= gap) continue;
    if (!best || left < best.left || (left === best.left && task.title < best.task.title)) {
      best = { task, perWeek, left };
    }
  }
  if (!best) return null;
  return {
    taskId: best.task.id,
    title: best.task.title,
    fromId: busiest.id,
    toId: quietest.id,
    perWeek: best.perWeek,
  };
}
