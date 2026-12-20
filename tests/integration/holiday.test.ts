import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { dismissHomecoming, endHoliday, startHoliday } from "@/app/actions/holiday";
import { shiftTasksDue } from "@/app/actions/tasks";
import { shiftDay, todayInZone, dueAtOn, formatInZone } from "@/lib/time";
import { holidayOf } from "@/lib/holiday";
import { createHomeWithMembers, createTask, formData, signIn, submit } from "../helpers/factories";
import { expectRedirect } from "../helpers/expect";

/**
 * The household's holiday (`Home.homeAgainOn`): booked and ended by the home's admins,
 * the homecoming offer declined by anybody, and always the home on screen's own row.
 */
let home: Awaited<ReturnType<typeof createHomeWithMembers>>["home"];
let admin: Awaited<ReturnType<typeof createHomeWithMembers>>["admin"];
let member: Awaited<ReturnType<typeof createHomeWithMembers>>["member"];
let today: string;

beforeEach(async () => {
  ({ home, admin, member } = await createHomeWithMembers());
  today = todayInZone();
  await signIn(admin);
});

const stored = async (id = home.id) =>
  (await prisma.home.findUniqueOrThrow({ where: { id }, select: { homeAgainOn: true } })).homeAgainOn;

describe("starting a holiday", () => {
  it("stores the day the home is home again", async () => {
    expect(await submit(startHoliday, { homeAgainOn: shiftDay(today, 10) })).toEqual({ ok: true });
    expect(await stored()).toBe(shiftDay(today, 10));
    expect(await holidayOf(home.id, today)).toEqual({ kind: "away", homeAgainOn: shiftDay(today, 10) });
  });

  it("refuses today, a day past, a day past a year and no day at all", async () => {
    for (const homeAgainOn of [today, shiftDay(today, -3), shiftDay(today, 400), "", "soon"]) {
      expect(await submit(startHoliday, { homeAgainOn })).toMatchObject({ ok: false });
    }
    expect(await stored()).toBeNull();
  });

  it("is administration: a plain member is turned away", async () => {
    await signIn(member);
    await expectRedirect(() => submit(startHoliday, { homeAgainOn: shiftDay(today, 5) }), "/dashboard");
    expect(await stored()).toBeNull();
  });

  it("only ever writes the home on screen, whatever the form says", async () => {
    const other = await createHomeWithMembers();
    await submit(startHoliday, { homeAgainOn: shiftDay(today, 5), homeId: other.home.id });
    expect(await stored(other.home.id)).toBeNull();
    expect(await stored()).toBe(shiftDay(today, 5));
  });
});

describe("coming home", () => {
  it("ends a holiday early on today, which is the homecoming", async () => {
    await prisma.home.update({ where: { id: home.id }, data: { homeAgainOn: shiftDay(today, 5) } });
    await endHoliday();
    expect(await stored()).toBe(today);
    expect(await holidayOf(home.id, today)).toEqual({ kind: "back", homeAgainOn: today });
  });

  it("lets a plain member decline the offer, but not end the holiday", async () => {
    await prisma.home.update({ where: { id: home.id }, data: { homeAgainOn: shiftDay(today, 5) } });
    await signIn(member);
    await expectRedirect(() => endHoliday(), "/dashboard");
    // Declining does nothing to a holiday still running.
    await dismissHomecoming();
    expect(await stored()).toBe(shiftDay(today, 5));

    await prisma.home.update({ where: { id: home.id }, data: { homeAgainOn: shiftDay(today, -1) } });
    await dismissHomecoming();
    expect(await stored()).toBeNull();
  });

  it("spreads the jobs that fell due with the analysis's own moves", async () => {
    const task = await createTask({
      homeId: home.id,
      createdById: admin.id,
      intervalDays: 7,
      nextDueAt: dueAtOn(shiftDay(today, -4))!,
    });
    await shiftTasksDue(formData({ move: `${task.id}|${shiftDay(today, -4)}|${shiftDay(today, 2)}` }));
    const moved = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
    expect(formatInZone(moved.nextDueAt, "yyyy-MM-dd")).toBe(shiftDay(today, 2));
  });
});
