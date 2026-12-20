import { describe, expect, it } from "vitest";
import { HOMECOMING_DAYS, holidayState, notAwayOn, spreadAfterHoliday } from "@/lib/holiday";
import type { BalanceTask } from "@/lib/task-balance";

// A Sunday, said as one.
const today = "2026-12-20";

const task = (id: string, dueDay: string, intervalDays: number | null = 7): BalanceTask => ({
  id,
  title: id,
  dueDay,
  intervalDays,
  assigneeId: null,
});

describe("holidayState", () => {
  it("is nothing with no date stored", () => {
    expect(holidayState(null, today)).toBeNull();
  });

  it("is away before the day it is home again, and back from that day", () => {
    expect(holidayState("2026-12-21", today)).toEqual({ kind: "away", homeAgainOn: "2026-12-21" });
    expect(holidayState(today, today)).toEqual({ kind: "back", homeAgainOn: today });
  });

  it("forgets a holiday HOMECOMING_DAYS after it ended", () => {
    expect(holidayState("2026-12-14", today)?.kind).toBe("back");
    expect(HOMECOMING_DAYS).toBe(7);
    expect(holidayState("2026-12-13", today)).toBeNull();
  });

  it("asks the reminder job for homes with no holiday or one already over", () => {
    expect(notAwayOn(today)).toEqual({ OR: [{ homeAgainOn: null }, { homeAgainOn: { lte: today } }] });
  });
});

describe("spreadAfterHoliday", () => {
  it("leaves alone what is not overdue, and every one-off", () => {
    expect(spreadAfterHoliday([task("later", "2026-12-22"), task("once", "2026-12-10", null)], today)).toEqual([]);
  });

  it("puts five overdue weekly jobs on five different days, the longest overdue first", () => {
    const spreads = spreadAfterHoliday(
      ["a", "b", "c", "d", "e"].map((id, index) => task(id, `2026-12-1${index}`)),
      today,
    );
    expect(spreads.map((spread) => spread.taskId)).toEqual(["a", "b", "c", "d", "e"]);
    expect(new Set(spreads.map((spread) => spread.toDay)).size).toBe(5);
    expect(spreads[0]).toEqual({ taskId: "a", title: "a", fromDay: "2026-12-10", toDay: today });
  });

  it("steers round the days already busy", () => {
    const spreads = spreadAfterHoliday(
      [task("busy1", today), task("busy2", "2026-12-21"), task("late", "2026-12-15")],
      today,
    );
    expect(spreads).toEqual([{ taskId: "late", title: "late", fromDay: "2026-12-15", toDay: "2026-12-22" }]);
  });

  it("does a daily job today, and never puts a job past its own interval", () => {
    const spreads = spreadAfterHoliday(
      [task("busy", today), task("daily", "2026-12-18", 1), task("third", "2026-12-18", 3)],
      today,
    );
    expect(spreads.find((spread) => spread.taskId === "daily")?.toDay).toBe(today);
    expect(spreads.find((spread) => spread.taskId === "third")!.toDay <= "2026-12-22").toBe(true);
  });
});
