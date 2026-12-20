import type { HomeLanguage } from "@prisma/client";
import { SubmitButton } from "@/components/submit-button";
import { endHoliday, dismissHomecoming } from "@/app/actions/holiday";
import { shiftTasksDue } from "@/app/actions/tasks";
import type { Holiday, Spread } from "@/lib/holiday";
import { readDayInZone } from "@/lib/time";
import { sayIn } from "@/lib/copy/say";
import { DATE } from "@/lib/copy/dates";
import { APP } from "@/lib/copy/app";
import { HOLIDAY } from "@/lib/copy/holiday";

/**
 * The household's holiday as a card: while away, the day it is home again and (for an
 * admin) "We are home"; just back, the jobs that fell due meanwhile and the one press
 * that spreads them over the week (`shiftTasksDue`, each move checked as the analysis's
 * are), or "No thanks". Drawn on `/tasks` and on the dashboard alike.
 *
 * No `"use client"` and no context: rendered from server pages, so `language` is a prop.
 */
export function HolidayCard({
  holiday,
  spreads,
  canEnd,
  language,
}: {
  holiday: NonNullable<Holiday>;
  /** The homecoming's moves; with none, a just-back home draws nothing. */
  spreads: Spread[];
  /** Whether "We are home" is offered — the home's admins'. */
  canEnd: boolean;
  language: HomeLanguage;
}) {
  const say = sayIn(language);
  const day = (value: string) => readDayInZone(value, DATE.weekdayDayMonth, language);

  if (holiday.kind === "away") {
    return (
      <section aria-label={say(HOLIDAY.awayTitle)} className="mb-4 rounded-2xl bg-[var(--band)] p-4">
        <p className="flex items-center gap-2 font-medium">
          <span aria-hidden="true">🌴</span>
          {say(HOLIDAY.awayTitle)}
        </p>
        <p className="mt-1 text-sm text-slate-600">{say(HOLIDAY.awayUntil, { day: day(holiday.homeAgainOn) })}</p>
        {canEnd && (
          <form action={endHoliday} className="mt-3">
            <SubmitButton variant="secondary" pendingLabel={say(APP.saving)}>
              {say(HOLIDAY.endNow)}
            </SubmitButton>
          </form>
        )}
      </section>
    );
  }

  if (spreads.length === 0) return null;
  return (
    <section aria-label={say(HOLIDAY.backTitle)} className="mb-4 rounded-2xl bg-[var(--band)] p-4">
      <p className="flex items-center gap-2 font-medium">
        <span aria-hidden="true">🧳</span>
        {say(HOLIDAY.backTitle)}
      </p>
      <p className="mt-1 text-sm text-slate-600">{say(HOLIDAY.backFell, { count: spreads.length })}</p>
      <ul className="mt-2 space-y-0.5 text-sm text-slate-600">
        {spreads.map((spread) => (
          <li key={spread.taskId} className="truncate">
            {/* Within the week, the weekday alone says which day. */}
            {say(HOLIDAY.move, { task: spread.title, day: readDayInZone(spread.toDay, DATE.weekday, language) })}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        <form action={shiftTasksDue}>
          {spreads.map((spread) => (
            <input
              key={spread.taskId}
              type="hidden"
              name="move"
              value={`${spread.taskId}|${spread.fromDay}|${spread.toDay}`}
            />
          ))}
          <SubmitButton pendingLabel={say(APP.saving)}>{say(HOLIDAY.spread)}</SubmitButton>
        </form>
        <form action={dismissHomecoming}>
          <SubmitButton variant="secondary" pendingLabel={say(APP.saving)}>
            {say(HOLIDAY.noThanks)}
          </SubmitButton>
        </form>
      </div>
    </section>
  );
}
