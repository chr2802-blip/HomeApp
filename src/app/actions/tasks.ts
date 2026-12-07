"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireHomeUser } from "@/lib/auth";
import { homeDb } from "@/lib/home-db";
import { homeScoped } from "@/lib/scoped";
import { optionalText, readForm, requiredText } from "@/lib/form";
import { dueAtDaysFrom, dueAtOn, formatInZone, todayInZone } from "@/lib/time";
import { readEmojiChoice } from "@/lib/emoji";
import { discardPhoto, discardReplaced, readPhotoChoice } from "@/lib/photos";
import {
  MAX_INTERVAL_DAYS,
  REPEAT_FIELD,
  REPEAT_ONCE,
  isFinished,
  isOneOff,
  snoozedTo,
} from "@/lib/tasks";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { sayIn, type Say } from "@/lib/copy/say";
import { TASKS } from "@/lib/copy/tasks";

// eslint-disable-next-line no-restricted-syntax -- found by id across every home the caller belongs to (not only the one on screen); homeScoped then asserts access
const taskInScope = homeScoped("Task", (id) => prisma.task.findUnique({ where: { id } }));

/** Create and edit take the same fields; only the name of the date differs. */
function taskSchema(say: Say) {
  return z.object({
    title: requiredText(say(TASKS.nameRequired)),
    notes: optionalText,
  });
}

function intervalSchema(say: Say) {
  const message = say(TASKS.intervalMessage, { max: MAX_INTERVAL_DAYS });
  return z.coerce.number({ error: message }).int(message).min(1, message).max(MAX_INTERVAL_DAYS, message);
}

function refreshTaskViews() {
  // The layout, so a task's own page under it is refreshed along with the list.
  revalidatePath("/tasks", "layout");
  revalidatePath("/dashboard");
  revalidatePath("/settings/done");
}

/**
 * How often the task comes back, or null when it is a one-off.
 *
 * The repeat picker says which kind it is in its own field, so an interval arriving
 * alongside "just once" is ignored rather than argued with: the person chose the kind,
 * and the number is left over from the box that was on screen a moment earlier.
 *
 * A form that says nothing about the kind is read as recurring, which is what every
 * task was before one-offs existed — so an interval is still required, and still
 * checked, for anything that has not opted in.
 */
function readInterval(formData: FormData, say: Say) {
  if (String(formData.get(REPEAT_FIELD) ?? "") === REPEAT_ONCE) {
    return { ok: true as const, intervalDays: null };
  }

  const parsed = intervalSchema(say).safeParse(formData.get("intervalDays"));
  return parsed.success
    ? { ok: true as const, intervalDays: parsed.data }
    : { ok: false as const, error: parsed.error.issues[0]?.message ?? say(TASKS.intervalMessage, { max: MAX_INTERVAL_DAYS }) };
}

/**
 * The member a task is being handed to, checked against the home before it is stored.
 *
 * The picker only offers this home's members, but the value arrives in a form and a
 * form can say anything. Asking through `homeDb` makes the check the query itself:
 * another household's member is simply not found, so there is no comparison to forget.
 *
 * A blank value means the whole household, which is what an unassigned task has always
 * meant.
 */
async function readAssignee(formData: FormData, homeId: string) {
  const id = String(formData.get("assigneeId") ?? "").trim();
  if (!id) return { ok: true as const, assigneeId: null };

  const member = await homeDb(homeId).homeMember.findFirst({ where: { userId: id } });
  return member ? { ok: true as const, assigneeId: member.userId } : { ok: false as const };
}

/** A blank date means "leave it alone"; anything else has to be a real date. */
function readDueDate(formData: FormData, field: string, label: string) {
  const raw = String(formData.get(field) ?? "").trim();
  if (!raw) return { ok: true as const, dueAt: null };

  const dueAt = dueAtOn(raw);
  return dueAt ? { ok: true as const, dueAt } : { ok: false as const, label };
}

export async function createTask(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const form = readForm(taskSchema(say), formData, user.homeLanguage);
  if (!form.ok) return fail(form.error);

  const repeat = readInterval(formData, say);
  if (!repeat.ok) return fail(repeat.error);

  const due = readDueDate(formData, "firstDueAt", say(TASKS.firstDueNotReal));
  if (!due.ok) return fail(due.label);

  const assignee = await readAssignee(formData, user.homeId);
  if (!assignee.ok) return fail(say(TASKS.notAMember));

  const photo = await readPhotoChoice(formData, user.homeId, user.homeLanguage);
  if (!photo.ok) return fail(photo.error);

  await homeDb(user.homeId).task.create({
    data: {
      ...form.fields,
      homeId: user.homeId,
      intervalDays: repeat.intervalDays,
      nextDueAt: due.dueAt ?? dueAtDaysFrom(0),
      assigneeId: assignee.assigneeId,
      emoji: readEmojiChoice(formData) ?? null,
      photoId: photo.photoId ?? null,
      createdById: user.id,
    },
  });

  refreshTaskViews();
  return ok();
}

export async function updateTask(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const task = await taskInScope(String(formData.get("taskId")));
  const form = readForm(taskSchema(say), formData, user.homeLanguage);
  if (!form.ok) return fail(form.error);

  const repeat = readInterval(formData, say);
  if (!repeat.ok) return fail(repeat.error);

  const due = readDueDate(formData, "nextDueAt", say(TASKS.dueNotReal));
  if (!due.ok) return fail(due.label);

  const assignee = await readAssignee(formData, task.homeId);
  if (!assignee.ok) return fail(say(TASKS.notAMember));

  const photo = await readPhotoChoice(formData, task.homeId, user.homeLanguage);
  if (!photo.ok) return fail(photo.error);

  await homeDb(task.homeId).task.update({
    where: { id: task.id },
    data: {
      ...form.fields,
      intervalDays: repeat.intervalDays,
      nextDueAt: due.dueAt ?? task.nextDueAt,
      assigneeId: assignee.assigneeId,
      emoji: readEmojiChoice(formData),
      photoId: photo.photoId,
      // Giving a finished one-off a repeat brings it back to life, and a task that is
      // back on the list has not been done yet. Left alone it would show as recurring
      // and completed on a date it will never come round to again.
      ...(isOneOff(task) && repeat.intervalDays !== null && { lastCompletedAt: null }),
    },
  });

  // Only once the row no longer points at it, so a failed update cannot leave a task
  // holding a picture that has already gone.
  await discardReplaced(task.homeId, task.photoId, photo.photoId);

  refreshTaskViews();
  return ok();
}

export async function completeTask(formData: FormData) {
  const task = await taskInScope(String(formData.get("taskId")));
  const user = await requireHomeUser();
  const now = new Date();

  // The press and who made it, together: Settings' "Done" tab counts the rows, and a
  // task marked done with nobody credited would be a job the tab says nobody did.
  await prisma.$transaction([
    // A batch transaction takes only the base client's queries, so the home is spelled out.
    // eslint-disable-next-line no-restricted-syntax -- batch transaction; home spelled out in the where
    prisma.task.update({
      where: { id: task.id, homeId: task.homeId },
      data: {
        lastCompletedAt: now,
        lastNotifiedAt: null,
        // A recurring task books itself in again, counted from today rather than from the
        // date it slipped past. A one-off is finished, so its date stays where it was:
        // moving it on would put a done thing back in the diary. Spelled out rather than
        // asked through `isOneOff`, which reads the same but tells the compiler nothing
        // about the number below it.
        ...(task.intervalDays !== null && { nextDueAt: dueAtDaysFrom(task.intervalDays, now) }),
      },
    }),
    // Plain `prisma`, with the home spelled out, because a batch transaction takes only
    // the base client's queries; the task was found through `taskInScope`, so its home is
    // the caller's.
    // eslint-disable-next-line no-restricted-syntax -- batch transaction; home spelled out in the data
    prisma.taskCompletion.create({
      data: { homeId: task.homeId, taskId: task.id, title: task.title, userId: user.id, completedAt: now },
    }),
  ]);

  refreshTaskViews();
}

/**
 * Puts a task off until tomorrow, without completing it and without opening its form.
 *
 * "Not today" is the most common thing a household has to say about a due task, and
 * until now the only two ways of saying it were a completion it had not earned and a
 * trip through the edit sheet to type a date. So this writes the one column that answers
 * it and nothing else: the interval stays, `lastCompletedAt` stays, and no record of the
 * deferral is kept — a task put off three times is still a task nobody has done, which
 * is what its due date already says.
 *
 * `lastNotifiedAt` is deliberately left alone. It is the reminder job's own bookkeeping,
 * and clearing it would ask for a second push about a task somebody has just told the
 * app they are not doing today; tomorrow's run is a day later than today's and so past
 * the job's own cutoff anyway.
 *
 * A finished one-off is not due on any day, so there is nothing to put off — the same
 * early return `reopenTask` makes for the mirror-image case.
 */
export async function snoozeTask(formData: FormData) {
  const task = await taskInScope(String(formData.get("taskId")));
  if (isFinished(task)) return;

  await homeDb(task.homeId).task.update({
    where: { id: task.id },
    data: { nextDueAt: snoozedTo(task) },
  });

  refreshTaskViews();
}

/**
 * Moves a recurring task's next date — the analysis's "Move" on `/tasks`. The rhythm
 * goes with it: the interval is untouched, so every later visit moves the same number of
 * days, which is the whole point of evening the days out.
 *
 * The press names the day it was moving the job *from*, and a task no longer due that
 * day is left alone: a sheet left open while somebody did the job (or moved it on
 * another phone) is offering yesterday's answer. Never onto a day already past.
 */
export async function shiftTaskDue(formData: FormData) {
  if (await moveTask(String(formData.get("taskId")), formData.get("fromDay"), formData.get("toDay"))) {
    refreshTaskViews();
  }
}

/**
 * Every move the analysis suggests, in one press — each sent as its own
 * `taskId|fromDay|toDay` under `move`, and each checked exactly as `shiftTaskDue`
 * checks one. A task moved meanwhile is skipped, and the rest still move.
 */
export async function shiftTasksDue(formData: FormData) {
  let moved = false;
  for (const entry of formData.getAll("move")) {
    const [taskId, fromDay, toDay] = String(entry).split("|");
    if (!taskId) continue;
    // One at a time: a handful of rows, and each is checked against its own home.
    if (await moveTask(taskId, fromDay ?? null, toDay ?? null)) moved = true;
  }
  if (moved) refreshTaskViews();
}

async function moveTask(taskId: string, from: unknown, to: unknown) {
  const task = await taskInScope(taskId);
  if (isOneOff(task)) return false;

  const fromDay = String(from ?? "");
  const toDay = String(to ?? "");
  const dueAt = dueAtOn(toDay);
  if (!dueAt || toDay < todayInZone()) return false;
  if (formatInZone(task.nextDueAt, "yyyy-MM-dd") !== fromDay) return false;

  await homeDb(task.homeId).task.update({ where: { id: task.id }, data: { nextDueAt: dueAt } });
  return true;
}

/**
 * Hands a task to another member of its home — the analysis's other suggestion. Read
 * through `readAssignee`, so somebody outside the task's home is simply not found.
 */
export async function reassignTask(formData: FormData) {
  const task = await taskInScope(String(formData.get("taskId")));
  const assignee = await readAssignee(formData, task.homeId);
  if (!assignee.ok || !assignee.assigneeId) return;

  await homeDb(task.homeId).task.update({
    where: { id: task.id },
    data: { assigneeId: assignee.assigneeId },
  });
  refreshTaskViews();
}

/**
 * Puts a finished one-off back on the list — the undo for a "Mark done" pressed on the
 * wrong card.
 *
 * The due date is left where it was rather than moved to today: the task was due when
 * it was due, and something marked done by mistake should come back looking exactly as
 * it did.
 */
export async function reopenTask(formData: FormData) {
  const task = await taskInScope(String(formData.get("taskId")));

  // Only a one-off is ever finished, so only a one-off has anything to reopen. A
  // recurring task reaching here would lose the date it was last done for nothing.
  if (!isOneOff(task)) return;

  // The Done being undone never happened, so the tab should not credit anybody with it.
  const last = await homeDb(task.homeId).taskCompletion.findFirst({
    where: { taskId: task.id },
    orderBy: { completedAt: "desc" },
    select: { id: true },
  });
  // A batch transaction takes only the base client's queries, so the home is spelled out.
  await prisma.$transaction([
    // eslint-disable-next-line no-restricted-syntax -- batch transaction; home spelled out in the where
    prisma.task.update({ where: { id: task.id, homeId: task.homeId }, data: { lastCompletedAt: null } }),
    // eslint-disable-next-line no-restricted-syntax -- batch transaction; home spelled out in the where
    ...(last ? [prisma.taskCompletion.delete({ where: { id: last.id, homeId: task.homeId } })] : []),
  ]);

  refreshTaskViews();
}

export async function deleteTask(formData: FormData) {
  const task = await taskInScope(String(formData.get("taskId")));
  await homeDb(task.homeId).task.delete({ where: { id: task.id } });
  // Nothing else can be pointing at it: a picture belongs to the one thing it was
  // added to.
  await discardPhoto(task.homeId, task.photoId);
  refreshTaskViews();
  // The task's own page is one of the places it is deleted from, and it has nothing
  // left to show; `/tasks` is where it would have been listed either way.
  redirect("/tasks");
}
