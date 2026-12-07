"use client";

import { useState } from "react";
import { Modal, ModalBody } from "@/components/modal";
import { SubmitButton } from "@/components/submit-button";
import { useLanguage } from "@/components/language-provider";
import { reassignTask, shiftTaskDue } from "@/app/actions/tasks";
import type { Balance } from "@/lib/task-balance";
import type { HomeLanguage } from "@prisma/client";
import { formatDayInZone, readDayInZone } from "@/lib/time";
import { sayIn } from "@/lib/copy/say";
import { DATE } from "@/lib/copy/dates";
import { TASKS } from "@/lib/copy/tasks";
import { APP } from "@/lib/copy/app";

/** A tenth is as fine as a household's week is worth reading, in the language's own decimal mark. */
function decimal(value: number, language: HomeLanguage) {
  const text = (Math.round(value * 10) / 10).toString();
  return language === "DA" ? text.replace(".", ",") : text;
}

/**
 * The "Analyse" button on `/tasks` and the sheet it opens: how the household's jobs fall
 * over the next four weeks, which few moves would even the days out, and whether one
 * person's name is on far more than another's. The numbers are `analyseBalance`'s
 * (`src/lib/task-balance.ts`), worked out by the page; every suggestion is one press that
 * changes one task, and the page — and so this sheet — is worked out again after it.
 *
 * A sheet of the whole screen rather than a drawer: it is read, two charts and a list,
 * and a drawer grown to that height is a full sheet with a gap at the top.
 */
export function TaskBalance({
  balance,
  names,
}: {
  balance: Balance;
  /** Member id → name, for the people section. */
  names: Record<string, string>;
}) {
  const language = useLanguage();
  const say = sayIn(language);
  const [open, setOpen] = useState(false);

  const { days, before, after, weekdays, shifts, people, reassign } = balance;
  const total = before.reduce((sum, count) => sum + count, 0);
  const peak = Math.max(1, ...before, ...after);
  const busiest = before.indexOf(Math.max(...before));
  const day = (value: string) => readDayInZone(value, DATE.weekdayDayMonth, language);
  const short = (value: string) => readDayInZone(value, DATE.weekdayShort, language);

  // Monday first, labelled from the window itself so the names are the language's own.
  const weekdayLabels = Array.from({ length: 7 }, (_, weekday) => {
    const at = days.find((value) => Number(formatDayInZone(value, "i")) - 1 === weekday);
    return at ? short(at) : "";
  });
  const weekdayPeak = Math.max(1, ...weekdays);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="press-button inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-100"
      >
        <BalanceIcon />
        {say(TASKS.balanceButton)}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={say(TASKS.balanceTitle)}>
        <ModalBody className="space-y-6">
          {total === 0 ? (
            <p className="text-sm text-slate-500">{say(TASKS.balanceNothing)}</p>
          ) : (
            <>
              <section>
                <p className="text-sm text-slate-600">
                  {say(TASKS.balanceWindow, { average: decimal(total / days.length, language) })}
                </p>
                <p className="mt-1 text-sm font-medium">
                  {say(TASKS.balanceBusiest, { day: day(days[busiest]!), count: before[busiest]! })}
                </p>

                {/* Two strips of the same 28 days, the second with every move made. The
                    drawing is aria-hidden; the sentences above and below say it. */}
                <div aria-hidden="true" className="mt-4 space-y-3">
                  <Strip label={say(TASKS.balanceNow)} counts={before} peak={peak} />
                  {shifts.length > 0 && (
                    <Strip label={say(TASKS.balanceAfter)} counts={after} peak={peak} soft />
                  )}
                  <div className="flex justify-between pl-24 text-[10px] text-slate-400">
                    <span>{short(days[0]!)}</span>
                    <span>{short(days[days.length - 1]!)}</span>
                  </div>
                </div>
                <span className="sr-only">{say(TASKS.balanceChart)}</span>
              </section>

              <section>
                <h3 className="mb-2 text-xs font-semibold text-slate-500 uppercase">
                  {say(TASKS.balanceWeekdays)}
                </h3>
                <div className="flex h-24 items-end gap-2">
                  {weekdays.map((average, weekday) => (
                    <div key={weekday} className="flex flex-1 flex-col items-center gap-1">
                      <span className="text-[10px] text-slate-500 tabular-nums">
                        {decimal(average, language)}
                      </span>
                      <div
                        aria-hidden="true"
                        className="w-full rounded-t-md bg-[var(--accent)]"
                        style={{ height: `${Math.max(2, (average / weekdayPeak) * 56)}px` }}
                      />
                      <span className="text-[11px] text-slate-600">{weekdayLabels[weekday]}</span>
                    </div>
                  ))}
                </div>
              </section>

              <section>
                <p className="text-sm text-slate-600">
                  {say(shifts.length > 0 ? TASKS.balanceUneven : TASKS.balanceEven)}
                </p>
                {shifts.length > 0 && (
                  <ul className="mt-3 divide-y divide-slate-100 rounded-2xl border border-slate-200">
                    {shifts.map((shift) => (
                      <li key={shift.taskId} className="flex items-center gap-3 px-4 py-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{shift.title}</p>
                          <p className="text-xs text-slate-500">
                            {say(TASKS.balanceMove, { from: day(shift.fromDay), to: day(shift.toDay) })}
                          </p>
                        </div>
                        <form action={shiftTaskDue}>
                          <input type="hidden" name="taskId" value={shift.taskId} />
                          <input type="hidden" name="fromDay" value={shift.fromDay} />
                          <input type="hidden" name="toDay" value={shift.toDay} />
                          <SubmitButton variant="secondary" pendingLabel={say(APP.saving)}>
                            {say(TASKS.balanceMoveButton)}
                          </SubmitButton>
                        </form>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}

          {people.length > 1 && (
            <section>
              <h3 className="mb-2 text-xs font-semibold text-slate-500 uppercase">
                {say(TASKS.balancePeople)}
              </h3>
              {people.every((person) => person.perWeek === 0) ? (
                <p className="text-sm text-slate-500">{say(TASKS.balanceNoNames)}</p>
              ) : (
                <>
                  <ul className="space-y-1.5">
                    {people.map((person) => (
                      <li key={person.id} className="flex justify-between text-sm">
                        <span>{names[person.id]}</span>
                        <span className="text-slate-500 tabular-nums">
                          {say(TASKS.balancePerWeek, { count: decimal(person.perWeek, language) })}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {reassign && (
                    <div className="mt-3 rounded-2xl bg-[var(--band)] p-4">
                      <p className="text-sm">
                        {say(TASKS.balanceReassign, {
                          from: names[reassign.fromId] ?? "",
                          to: names[reassign.toId] ?? "",
                          task: reassign.title,
                        })}
                      </p>
                      <form action={reassignTask} className="mt-3">
                        <input type="hidden" name="taskId" value={reassign.taskId} />
                        <input type="hidden" name="assigneeId" value={reassign.toId} />
                        <SubmitButton variant="secondary" pendingLabel={say(APP.saving)}>
                          {say(TASKS.balanceReassignButton, { name: names[reassign.toId] ?? "" })}
                        </SubmitButton>
                      </form>
                    </div>
                  )}
                  <p className="mt-3 text-xs text-slate-500">{say(TASKS.balanceShared)}</p>
                </>
              )}
            </section>
          )}
        </ModalBody>
      </Modal>
    </>
  );
}

/** One row of day bars, scaled to the larger of the two strips so they compare. */
function Strip({
  label,
  counts,
  peak,
  soft = false,
}: {
  label: string;
  counts: number[];
  peak: number;
  soft?: boolean;
}) {
  return (
    <div className="flex items-end gap-2">
      <span className="w-22 shrink-0 text-xs text-slate-500">{label}</span>
      <div className="flex h-12 flex-1 items-end gap-[2px]">
        {counts.map((count, index) => (
          <div
            key={index}
            className={`flex-1 rounded-t-[2px] bg-[var(--accent)] ${soft ? "opacity-45" : ""}`}
            style={{ height: count === 0 ? "2px" : `${(count / peak) * 100}%` }}
          />
        ))}
      </div>
    </div>
  );
}

function BalanceIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M4 20V10M10 20V4M16 20v-8M22 20H2" />
    </svg>
  );
}
