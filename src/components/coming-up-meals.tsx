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

/**
 * The days ahead, one row each: the day, the dish's picture in a circle and its name. A
 * planned recipe opens the recipe itself — "what is Thursday's dinner" is answered by the
 * recipe, and the plan is a tap away under "Madplan". Leftovers, a night out and an
 * unplanned day open the meal plan, where they are decided.
 */
function Rows({ days, language }: { days: MealDay[]; language: HomeLanguage }) {
  const say = sayIn(language);
  return (
    <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
      {days.map((day) => (
        <Link
          key={day.day}
          href={day.recipeId ? `/recipes/${day.recipeId}` : "/meals"}
          className="press-card flex items-center gap-3 px-3 py-2"
        >
          <div className="w-10 shrink-0 text-center leading-tight">
            <p className="text-[10px] font-semibold text-slate-400 uppercase">
              {readDayInZone(day.day, DATE.weekdayShort, language)}
            </p>
            <p className="text-base font-semibold text-slate-700 tabular-nums">{Number(day.day.slice(8))}</p>
          </div>
          {day.kind === "none" ? (
            <>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-dashed border-slate-300 text-slate-400">
                +
              </span>
              <span className="text-sm text-slate-400">{say(DASHBOARD.planADay)}</span>
            </>
          ) : (
            <>
              <PhotoThumb photoId={day.photoId} alt="" emoji={faceFor(day)} className="h-10 w-10 rounded-full!" />
              <span className="min-w-0 truncate text-sm font-medium text-slate-800">{what(day, language)}</span>
            </>
          )}
        </Link>
      ))}
    </div>
  );
}

export function ComingUpMeals({ days, language }: { days: MealDay[]; language: HomeLanguage }) {
  return <Rows days={days} language={language} />;
}
