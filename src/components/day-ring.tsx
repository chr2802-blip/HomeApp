import type { HomeLanguage } from "@prisma/client";
import type { DayWork } from "@/lib/day-work";
import { sayIn } from "@/lib/copy/say";
import { DASHBOARD } from "@/lib/copy/dashboard";
import { DayCelebration } from "@/components/day-celebration";

/** The ring's circumference in its own 36-unit viewBox: 2π × 15.5. */
const CIRCUMFERENCE = 97.4;

/**
 * How the household's day is going, as a ring beside the greeting.
 *
 * **The denominator is today's own work** — what is due by midnight, overdue included,
 * plus what was done today and is not due again before it ends (`dayWorkload` in
 * `lib/day-work.ts`). It was the week's until 2026-12: a ring that could not be finished
 * before Sunday was a ring nobody ever saw full on the screen about today.
 *
 * **A ring in the header rather than a card of its own**: beside the greeting it costs
 * no height at all. The sentence is here for a screen reader, and the drawing is
 * `aria-hidden` — the same split every chart in the app makes.
 *
 * It stays the household's rhythm and not a person's, which is the same choice the
 * streak makes and the reason neither says who. The fill is the home's `--accent`,
 * because this is the household's own progress. A whole day done fills the ring solid
 * and hands the moment to `DayCelebration`, which decides whether it is news.
 */
export function DayRing({
  day,
  homeId,
  today,
  language,
}: {
  day: DayWork;
  homeId: string;
  /** The household's day, "yyyy-MM-dd" — the celebration happens once per one. */
  today: string;
  language: HomeLanguage;
}) {
  const say = sayIn(language);
  const { done, outstanding } = day;
  const total = done + outstanding;

  // Nothing to say rather than a ring of nothing: a day with nothing due and nothing
  // done is a quiet day, and the line under the greeting already says so.
  if (total === 0) return null;
  const allDone = outstanding === 0;

  return (
    // A whole day done is the one moment on this page worth a flourish: the ring fills
    // solid, bounces once as the page arrives and the fraction becomes the house, which
    // is what all those jobs were for. Once — `animate-day-done` does not repeat.
    <div className={`relative h-16 w-16 shrink-0 ${allDone ? "animate-day-done" : ""}`}>
      {allDone && (
        <>
          {/* A ring of light leaves the full ring twice as it lands, then is gone. */}
          <span aria-hidden="true" className="animate-day-glow absolute inset-0 rounded-full" />
          <span
            aria-hidden="true"
            className="animate-day-glow absolute inset-0 rounded-full [animation-delay:450ms]"
          />
          <DayCelebration
            homeId={homeId}
            today={today}
            message={say(DASHBOARD.dayCheer)}
            title={say(DASHBOARD.dayMedal)}
          />
        </>
      )}
      <span className="sr-only">
        {allDone
          ? say(DASHBOARD.dayAllDone, { done })
          : say(DASHBOARD.dayOfTotalDone, { done, total })}
      </span>
      <svg viewBox="0 0 36 36" className="h-16 w-16 -rotate-90" aria-hidden="true">
        <circle
          cx="18"
          cy="18"
          r="15.5"
          fill={allDone ? "var(--accent)" : "none"}
          stroke="var(--color-slate-200)"
          strokeWidth="3.5"
        />
        {done > 0 && (
          <circle
            cx="18"
            cy="18"
            r="15.5"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={`${(done / total) * CIRCUMFERENCE} ${CIRCUMFERENCE}`}
          />
        )}
      </svg>
      <div
        aria-hidden="true"
        className="absolute inset-0 flex flex-col items-center justify-center leading-none"
      >
        {allDone ? (
          <span className="animate-day-done-mark text-2xl">🎉</span>
        ) : (
          <>
            <span className="text-sm font-semibold tabular-nums">
              {done}/{total}
            </span>
            <span className="mt-0.5 text-[9px] text-slate-500">{say(DASHBOARD.jobs)}</span>
          </>
        )}
      </div>
    </div>
  );
}
