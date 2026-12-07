import { beforeEach, describe, expect, it } from "vitest";
import { dayWorkload } from "@/lib/day-work";
import { createHomeWithMembers, createTask } from "../helpers/factories";

/**
 * Which tasks are today's, and which side of the dashboard's ring each falls on.
 *
 * Most cases here are about a recurring task, because a one-off is the easy half: done
 * once and gone. A recurring task is never finished, so "completed today" and "still
 * owed" are not opposites — and the two ways of getting that wrong are a task counted
 * twice, which makes a household of one job read "1 of 2", and a task counted as done
 * while it is sitting there due again this evening.
 *
 * The clock is passed in rather than read, so these say midday and mean midday.
 */
let home: Awaited<ReturnType<typeof createHomeWithMembers>>["home"];
let member: Awaited<ReturnType<typeof createHomeWithMembers>>["member"];

beforeEach(async () => {
  ({ home, member } = await createHomeWithMembers());
});

/** Midday on Wednesday 3 June in the home's own zone (UTC + 2 in June). */
const NOON = new Date("2026-06-03T10:00:00Z");
/** Instants on that same day, and either side of it. */
const MORNING = new Date("2026-06-03T05:00:00Z");
const LATE_EVENING = new Date("2026-06-03T21:30:00Z");
const TOMORROW_MORNING = new Date("2026-06-04T07:00:00Z");
const YESTERDAY = new Date("2026-06-02T10:00:00Z");
const LAST_MONTH = new Date("2026-05-04T10:00:00Z");
const NEXT_WEEK = new Date("2026-06-10T10:00:00Z");

/** A task in this home, described by whatever the case is actually about. */
const task = (options: Partial<Parameters<typeof createTask>[0]>) =>
  createTask({ homeId: home.id, createdById: member.id, ...options });

describe("dayWorkload", () => {
  it("is nothing at all for a household with no tasks", async () => {
    expect(await dayWorkload(home.id, NOON)).toEqual({ done: 0, outstanding: 0 });
  });

  it("counts a task due later today, and stops at midnight", async () => {
    await task({ title: "Dishes", nextDueAt: LATE_EVENING, intervalDays: 1 });
    await task({ title: "Tomorrow", nextDueAt: TOMORROW_MORNING });

    expect(await dayWorkload(home.id, NOON)).toEqual({ done: 0, outstanding: 1 });
  });

  it("leaves the rest of the week out", async () => {
    await task({ title: "Bins", nextDueAt: NEXT_WEEK, intervalDays: 7 });

    expect(await dayWorkload(home.id, NOON)).toEqual({ done: 0, outstanding: 0 });
  });

  it("still owes everything overdue", async () => {
    await task({ title: "Since May", nextDueAt: LAST_MONTH });

    expect(await dayWorkload(home.id, NOON)).toEqual({ done: 0, outstanding: 1 });
  });

  it("counts a recurring task done today and not due again today as done", async () => {
    await task({ title: "Filter", nextDueAt: NEXT_WEEK, lastCompletedAt: MORNING });

    expect(await dayWorkload(home.id, NOON)).toEqual({ done: 1, outstanding: 0 });
  });

  it("counts one done this morning and due again tonight once, as still owed", async () => {
    await task({ title: "Feed the cat", nextDueAt: LATE_EVENING, intervalDays: 1, lastCompletedAt: MORNING });

    expect(await dayWorkload(home.id, NOON)).toEqual({ done: 0, outstanding: 1 });
  });

  it("ignores a completion from yesterday", async () => {
    await task({ title: "Filter", nextDueAt: NEXT_WEEK, lastCompletedAt: YESTERDAY });

    expect(await dayWorkload(home.id, NOON)).toEqual({ done: 0, outstanding: 0 });
  });

  it("counts a one-off finished today as done, whatever its date says", async () => {
    // A finished one-off keeps the date it was due, which is in the past for ever —
    // the exact row that would otherwise be owed every day from now on.
    await task({
      title: "Hang the shelf",
      intervalDays: null,
      nextDueAt: LAST_MONTH,
      lastCompletedAt: MORNING,
    });

    expect(await dayWorkload(home.id, NOON)).toEqual({ done: 1, outstanding: 0 });
  });

  it("keeps each household's day to itself", async () => {
    const neighbour = await createHomeWithMembers();
    await task({ nextDueAt: LATE_EVENING });
    await createTask({
      homeId: neighbour.home.id,
      createdById: neighbour.member.id,
      nextDueAt: LATE_EVENING,
    });

    expect(await dayWorkload(home.id, NOON)).toEqual({ done: 0, outstanding: 1 });
  });
});
