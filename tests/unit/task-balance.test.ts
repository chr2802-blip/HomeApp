import { describe, expect, it } from "vitest";
import { analyseBalance, type BalanceTask } from "@/lib/task-balance";
import { shiftDay } from "@/lib/time";

/** A Monday, so the weekday chart's first bar is the window's first day. */
const MONDAY = "2026-06-01";
const day = (offset: number) => shiftDay(MONDAY, offset);

let next = 0;
const task = (options: Partial<BalanceTask>): BalanceTask => ({
  id: `t${++next}`,
  title: `Task ${next}`,
  intervalDays: 7,
  dueDay: MONDAY,
  assigneeId: null,
  ...options,
});

describe("analyseBalance", () => {
  it("lays every visit of a recurring job across the four weeks", () => {
    const balance = analyseBalance([task({ intervalDays: 7 })], [], MONDAY);
    expect(balance.before.filter((count) => count > 0)).toHaveLength(4);
    expect(balance.weekdays[0]).toBe(1);
  });

  it("counts an overdue job on today", () => {
    const balance = analyseBalance([task({ dueDay: day(-5), intervalDays: null })], [], MONDAY);
    expect(balance.before[0]).toBe(1);
  });

  it("suggests nothing when the days are already even", () => {
    const tasks = [0, 1, 2, 3, 4, 5, 6].map((offset) => task({ dueDay: day(offset) }));
    expect(analyseBalance(tasks, [], MONDAY).shifts).toEqual([]);
  });

  it("moves weekly jobs off a crowded Monday, keeping each in the window as often", () => {
    const tasks = [1, 2, 3, 4].map((n) => task({ title: `Monday ${n}`, dueDay: day(0) }));
    const balance = analyseBalance(tasks, [], MONDAY);

    expect(balance.shifts.length).toBeGreaterThan(0);
    expect(Math.max(...balance.after)).toBeLessThan(Math.max(...balance.before));
    // Moving changes where the jobs fall, never how many there are.
    const sum = (counts: number[]) => counts.reduce((a, b) => a + b, 0);
    expect(sum(balance.after)).toBe(sum(balance.before));
    for (const shift of balance.shifts) {
      expect(Math.abs(shift.days)).toBeLessThanOrEqual(7);
      expect(shift.toDay >= MONDAY).toBe(true);
    }
  });

  it("gives every movable job a best day, spreading a crowded Monday across the week", () => {
    const tasks = [1, 2, 3, 4, 5, 6, 7].map((n) => task({ title: `Monday ${n}`, dueDay: day(0) }));
    const balance = analyseBalance(tasks, [], MONDAY);

    // A plan for all seven, and the seven weekly jobs end up one a day.
    expect(balance.plans).toHaveLength(7);
    expect(Math.max(...balance.after)).toBe(1);
    expect(balance.shifts).toHaveLength(6);
  });

  it("may move a fortnightly job a whole week", () => {
    // Every day busy except today and a fortnight from now.
    const busy = Array.from({ length: 28 }, (_, offset) => offset)
      .filter((offset) => offset !== 0 && offset !== 14)
      .map((offset) => task({ dueDay: day(offset), intervalDays: null }));
    const fortnightly = task({ title: "Fortnightly", dueDay: day(7), intervalDays: 14 });

    const { shifts } = analyseBalance([...busy, fortnightly], [], MONDAY);
    expect(shifts).toEqual([expect.objectContaining({ taskId: fortnightly.id, days: -7, toDay: MONDAY })]);
  });

  it("keeps a job where it is when moving it gains nothing", () => {
    const tasks = [0, 1, 2, 3, 4, 5, 6].map((offset) => task({ dueDay: day(offset) }));
    const { plans } = analyseBalance(tasks, [], MONDAY);
    expect(plans.every((plan) => plan.days === 0)).toBe(true);
  });

  it("never moves a daily job, a one-off or an overdue one", () => {
    const tasks = [
      task({ intervalDays: 1 }),
      task({ intervalDays: null }),
      task({ dueDay: day(-2) }),
      task({ dueDay: day(-1) }),
    ];
    expect(analyseBalance(tasks, [], MONDAY).shifts).toEqual([]);
  });

  it("suggests handing a job from the busiest person to the quietest", () => {
    const members = [
      { id: "alex", name: "Alex" },
      { id: "sam", name: "Sam" },
    ];
    const tasks = [0, 1, 2, 3].map((offset) => task({ dueDay: day(offset), assigneeId: "alex" }));
    const { people, reassign } = analyseBalance(tasks, members, MONDAY);

    expect(people).toEqual([
      { id: "alex", perWeek: 4 },
      { id: "sam", perWeek: 0 },
    ]);
    expect(reassign).toMatchObject({ fromId: "alex", toId: "sam", perWeek: 1 });
  });

  it("says nothing about people when nobody's name is on anything", () => {
    const members = [
      { id: "alex", name: "Alex" },
      { id: "sam", name: "Sam" },
    ];
    expect(analyseBalance([task({})], members, MONDAY).reassign).toBeNull();
  });
});
