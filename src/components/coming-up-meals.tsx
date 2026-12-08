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

/** A: one row per day, the dish's picture beside it — the week read top to bottom. */
function Rows({ days, language }: { days: MealDay[]; language: HomeLanguage }) {
  const say = sayIn(language);
  return (
    <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
      {days.map((day) => (
        <Link key={day.day} href="/meals" className="press-card flex items-center gap-3 px-3 py-2">
          <div className="w-10 shrink-0 text-center leading-tight">
            <p className="text-[10px] font-semibold text-slate-400 uppercase">
              {readDayInZone(day.day, DATE.weekdayShort, language)}
            </p>
            <p className="text-base font-semibold text-slate-700 tabular-nums">{Number(day.day.slice(8))}</p>
          </div>
          {day.kind === "none" ? (
            <>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-dashed border-slate-300 text-slate-400">
                +
              </span>
              <span className="text-sm text-slate-400">{say(DASHBOARD.planADay)}</span>
            </>
          ) : (
            <>
              <PhotoThumb photoId={day.photoId} alt="" emoji={faceFor(day)} className="h-10 w-10" />
              <span className="min-w-0 truncate text-sm font-medium text-slate-800">{what(day, language)}</span>
            </>
          )}
        </Link>
      ))}
    </div>
  );
}

/** B: picture cards in a row that scrolls — the week as something to look forward to. */
function Cards({ days, language }: { days: MealDay[]; language: HomeLanguage }) {
  const say = sayIn(language);
  return (
    <div className="-mx-4 flex snap-x scroll-px-4 gap-2.5 overflow-x-auto px-4 pb-1">
      {days.map((day) => (
        <Link key={day.day} href="/meals" className="press-card w-[128px] shrink-0 snap-start rounded-2xl">
          {day.kind === "none" ? (
            <div className="flex h-[132px] flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-slate-300 text-slate-400">
              <p className="text-[11px] font-semibold uppercase">{readDayInZone(day.day, DATE.weekdayShort, language)}</p>
              <span className="text-2xl leading-none">+</span>
              <span className="text-xs">{say(DASHBOARD.planADay)}</span>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="relative">
                <PhotoThumb photoId={day.photoId} alt="" emoji={faceFor(day)} className="h-[84px] w-full rounded-none text-2xl" />
                <span className="absolute top-1.5 left-1.5 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-slate-600 uppercase">
                  {readDayInZone(day.day, DATE.weekdayShort, language)}
                </span>
              </div>
              <p className="line-clamp-2 h-[48px] px-2 pt-1.5 text-xs leading-tight font-medium text-slate-800">
                {what(day, language)}
              </p>
            </div>
          )}
        </Link>
      ))}
    </div>
  );
}

/** C: the week as a strip of round faces, and tomorrow's dinner said in words under it. */
function Strip({ days, language }: { days: MealDay[]; language: HomeLanguage }) {
  const say = sayIn(language);
  const next = days[0]!;
  return (
    <Link href="/meals" className="press-card block rounded-2xl border border-slate-200 bg-white px-3 pt-3 pb-2.5">
      <div className="flex justify-between">
        {days.map((day) => (
          <div key={day.day} className="flex w-11 flex-col items-center gap-1">
            <p className="text-[10px] font-semibold text-slate-400 uppercase">
              {readDayInZone(day.day, DATE.weekdayShort, language)}
            </p>
            {day.kind === "none" ? (
              <span className="grid h-10 w-10 place-items-center rounded-full border border-dashed border-slate-300 text-sm text-slate-300">
                +
              </span>
            ) : (
              <PhotoThumb photoId={day.photoId} alt="" emoji={faceFor(day)} className="h-10 w-10 rounded-full! text-sm" />
            )}
          </div>
        ))}
      </div>
      <p className="mt-2.5 truncate border-t border-slate-100 pt-2 text-sm">
        <span className="text-slate-500">{say(DASHBOARD.tomorrow)}: </span>
        <span className={next.kind === "none" ? "text-slate-400" : "font-medium text-slate-800"}>{what(next, language)}</span>
      </p>
    </Link>
  );
}

export function ComingUpMeals({
  days,
  language,
  variant,
}: {
  days: MealDay[];
  language: HomeLanguage;
  variant: "rows" | "cards" | "strip";
}) {
  if (variant === "rows") return <Rows days={days} language={language} />;
  if (variant === "cards") return <Cards days={days} language={language} />;
  return <Strip days={days} language={language} />;
}
