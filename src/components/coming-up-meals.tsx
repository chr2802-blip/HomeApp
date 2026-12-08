import Link from "next/link";
import type { HomeLanguage } from "@prisma/client";
import { PhotoThumb } from "./photo";
import { sayIn } from "@/lib/copy/say";
import { DASHBOARD } from "@/lib/copy/dashboard";
import { DATE } from "@/lib/copy/dates";
import { MEALS } from "@/lib/copy/meals";
import { readDayInZone } from "@/lib/time";

/** One day ahead as the dashboard draws it. */
export type MealDay = {
  day: string;
  kind: "recipe" | "leftovers" | "out" | "none";
  title: string | null;
  /** The recipe cooked that day, which the row opens. */
  recipeId: string | null;
  photoId: string | null;
  face: string | null;
};

function what(day: MealDay, language: HomeLanguage) {
  const say = sayIn(language);
  if (day.kind === "recipe") return day.title!;
  if (day.kind === "leftovers") return say(MEALS.leftovers);
  if (day.kind === "out") return say(MEALS.eatingOut);
  return say(MEALS.nothingPlanned);
}

function faceFor(day: MealDay) {
  if (day.kind === "leftovers") return "🥡";
  if (day.kind === "out") return "🍽️";
  return day.face ?? "🍲";
}

/** Where a day leads: a planned recipe opens the recipe, anything else the meal plan. */
function hrefOf(day: MealDay) {
  return day.recipeId ? `/recipes/${day.recipeId}` : "/meals";
}

/**
 * The days ahead as a strip of round faces — the recipe's own picture where it has one —
 * with tomorrow's dinner said in words under it. Each face is its own way in: a planned
 * recipe opens the recipe, since "what is Thursday's dinner" is answered by the recipe;
 * leftovers, a night out and an unplanned day open the meal plan, where they are decided.
 */
export function ComingUpMeals({ days, language }: { days: MealDay[]; language: HomeLanguage }) {
  const say = sayIn(language);
  const next = days[0]!;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-2 pt-3 pb-2.5">
      <div className="flex justify-between">
        {days.map((day) => (
          <Link
            key={day.day}
            href={hrefOf(day)}
            aria-label={`${readDayInZone(day.day, DATE.weekdayShort, language)}: ${what(day, language)}`}
            className="press-icon flex w-12 flex-col items-center gap-1"
          >
            <span aria-hidden="true" className="text-[10px] font-semibold text-slate-400 uppercase">
              {readDayInZone(day.day, DATE.weekdayShort, language)}
            </span>
            {day.kind === "none" ? (
              <span
                aria-hidden="true"
                className="grid h-11 w-11 place-items-center rounded-full border border-dashed border-slate-300 text-sm text-slate-300"
              >
                +
              </span>
            ) : (
              <PhotoThumb photoId={day.photoId} alt="" emoji={faceFor(day)} className="h-11 w-11 rounded-full! text-sm" />
            )}
          </Link>
        ))}
      </div>
      <Link
        href={hrefOf(next)}
        className="press-text mt-1.5 block truncate border-t border-slate-100 px-1 py-1.5 text-sm"
      >
        <span className="text-slate-500">{say(DASHBOARD.tomorrow)}: </span>
        <span className={next.kind === "none" ? "text-slate-400" : "font-medium text-slate-800"}>{what(next, language)}</span>
      </Link>
    </div>
  );
}
