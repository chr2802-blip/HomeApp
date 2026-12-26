"use client";

import { lockScroll } from "@/lib/scroll-lock";
import type { HomeLanguage } from "@prisma/client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { clockLabel, MAX_STEP_MINUTES, type CookStep } from "@/lib/cook";
import { finishCook, findCook, leaveCook, showCook, startTimer, stopTimer, turnCook } from "@/lib/cook-session";
import { cheer, tick } from "@/lib/haptics";
import {
  portionsFor,
  STEP_FIELD,
  STEP_MINUTES_FIELD,
  STEP_TEXT_FIELD,
  STEP_USES_FIELD,
  TIMES_PARAM,
  timeLabel,
  timesLabel,
} from "@/lib/recipes";
import type { FormAction } from "@/lib/action-result";
import { Button, Input, Label, Textarea } from "@/components/ui";
import { Modal } from "@/components/modal";
import { DialogForm } from "@/components/form-dialog";
import { useFormAction } from "@/components/use-form-action";
import { useWakeLock } from "@/components/use-wake-lock";
import { cookHref, useKitchen } from "@/components/kitchen";
import { CookPicker, type CookChoice } from "@/components/cook-picker";
import { useLanguage } from "@/components/language-provider";
import { sayIn } from "@/lib/copy/say";
import { RECIPES } from "@/lib/copy/recipes";
import { APP } from "@/lib/copy/app";

/**
 * Action mode: a recipe read at the hob rather than at the table.
 *
 * One step fills the screen, with the ingredients that step uses beside it and nothing
 * else — the recipe is unchanged, this is a second way of reading the same one. The
 * pages turn like a cookbook's, leftwards to go on, because that is what lifting a
 * right-hand page over does and what every gallery on the phone already means by it.
 *
 * **It is portalled to `document.body`, and that is not a preference.** The app's layout
 * animates the page it renders with a keyframe that puts a `transform` on an ancestor,
 * and a transformed ancestor contains a fixed child — rendered in place, this surface
 * would be trapped under the header and the tab bar for as long as that ran. Portalling
 * also puts it above the tab bar's own `z-40`, and `data-theme` still reaches it, since
 * that lives on `<html>`.
 *
 * **The timers are not its own.** They belong to the kitchen (`components/kitchen.tsx`),
 * so leaving this screen — for the other recipe on the stove, the shopping list, anything
 * — leaves them running, and this screen draws every one of them, the other recipes'
 * too, each a way over to the recipe it is for.
 *
 * **More than one recipe can be on the stove**, and the others are a row of tabs under
 * the header: each goes to its recipe on the step it was left on, with the time left on
 * its nearest timer, and its cross takes it off the stove. The "+" beside Close puts
 * another one on (`CookPicker`). Switching *replaces* the address rather than pushing
 * one, so the back gesture does not walk back through every tab pressed. (The picker is
 * a sheet, and a sheet pushes one entry of its own that it never pops — see `Modal` — so
 * back straight after picking lands on the recipe it was opened over.)
 *
 * The whole thing works on a recipe that was never prepared: the steps show plainly,
 * with no ingredients and no timers, and the offer to prepare it is on the first page.
 * Guessing which ingredients a step uses by matching words against it would be the one
 * thing `lib/cook.ts` exists to refuse.
 */

/** How far a thumb must travel across before it counts as turning a page rather than
 *  tapping something or scrolling a long step. The same distance the one other swipe in
 *  this app uses (`meal-week.tsx`), because two swipes that disagree about what a swipe
 *  is are worse than either. */
const SWIPE_THRESHOLD_PX = 60;

export function CookMode({
  recipeId,
  title,
  steps,
  ingredients,
  prepared,
  prepareAction,
  editStepAction,
  times,
  servings,
  recipes,
  tonightId,
}: {
  recipeId: string;
  title: string;
  steps: CookStep[];
  ingredients: string[];
  prepared: boolean;
  /** Null for a recipe another home has shared: only its own home changes it. */
  prepareAction: FormAction | null;
  /** Saves one step corrected by hand (`editCookStep`). Null like `prepareAction`. */
  editStepAction: FormAction | null;
  /** How many times over this is being made — the amounts arrive already scaled; this is
   *  only for saying so, and for taking the same number back to the recipe page. */
  times: number;
  /** How many the recipe is written for, or null where nobody has said. */
  servings: number | null;
  /** Every recipe in the home, for putting another on the stove. */
  recipes: CookChoice[];
  /** The recipe on today's meal plan, where there is one. */
  tonightId: string | null;
}) {
  const router = useRouter();
  const recipeHref = `/recipes/${recipeId}${times !== 1 ? `?${TIMES_PARAM}=${times}` : ""}`;
  const [mounted, setMounted] = useState(false);
  const language = useLanguage();
  const say = sayIn(language);

  // Page 0 is the mise en place, then one page per step. The ingredients are a page
  // rather than a panel on every step because reading them all through once is what a
  // cook does before starting and never again. There is no page after the last step:
  // completing it is a close, not a turn.
  const pageCount = steps.length + 1;
  const [page, setPage] = useState(0);
  const [turn, setTurn] = useState<"next" | "back" | null>(null);

  const { kitchen, loaded, now, update, pushOffer, enablePush } = useKitchen();
  const [picking, setPicking] = useState(false);
  // The step whose sheet is open, by its index — held here rather than in `StepPage`, so
  // the sheet is drawn outside the swipeable `main`: React bubbles a portalled sheet's
  // pointer events up through its parents, and a drag inside it would turn the page.
  const [editing, setEditing] = useState<number | null>(null);

  // The screen stays on for as long as this is open. Nothing to press: somebody who has
  // opened the cooking view has already said what they are doing for the next half hour.
  useWakeLock(mounted);

  // Picking up where this recipe was left — by a phone that discarded the page, or by a
  // cook who went to see to another recipe (see `lib/cook-session.ts`). Read once the
  // kitchen has been, and before the first real render, so the surface never shows the
  // ingredients page and then jumps.
  useEffect(() => {
    if (!loaded || mounted) return;
    const saved = findCook(kitchen, recipeId);
    if (saved) setPage(Math.min(saved.page, pageCount - 1));
    setMounted(true);
    // Once, on arrival: what is stored afterwards is this visit's own.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  // On the stove, open, and on this page — said on every turn, so coming back finds it.
  useEffect(() => {
    if (!mounted) return;
    update((current, at) => showCook(current, { recipeId, title, times, page }, at));
  }, [mounted, update, recipeId, title, times, page]);

  // Leaving — Close, the back gesture, the other recipe — unmounts this and says the
  // screen is no longer open, and nothing else: the recipe stays on the stove and its
  // timers keep counting. A page the phone killed never runs this, which is how a fresh
  // load tells the two apart.
  useEffect(() => () => update((current) => leaveCook(current, recipeId)), [update, recipeId]);

  // The page behind must not scroll under the surface, the same way a sheet stops it.
  useEffect(() => {
    if (!mounted) return;
    return lockScroll();
  }, [mounted]);

  const goTo = useCallback(
    (next: number, direction: "next" | "back") => {
      if (next < 0 || next >= pageCount) return;
      setTurn(direction);
      setPage(next);
      // Beside the change rather than after it: feedback about a press must not wait on
      // a render, which is the same reason a list's tick is handled where it is.
      tick();
    },
    [pageCount],
  );

  const leave = useCallback(() => router.push(recipeHref), [router, recipeHref]);

  /** Over to another recipe on the stove, or onto the stove. */
  const switchTo = useCallback(
    (other: string) => {
      setPicking(false);
      router.replace(cookHref(kitchen, other));
    },
    [router, kitchen],
  );

  // The last page turns nowhere — turning past it is finishing, so it closes the mode
  // instead of moving to one more screen that only exists to say so. With another recipe
  // still on the stove, finishing this one is going back to that one.
  const complete = useCallback(() => {
    cheer();
    update((current) => finishCook(current, recipeId));
    const next = kitchen.cooks.find((cook) => cook.recipeId !== recipeId);
    if (next) switchTo(next.recipeId);
    else leave();
  }, [leave, update, recipeId, kitchen, switchTo]);

  const forward = useCallback(
    () => (page === pageCount - 1 ? complete() : goTo(page + 1, "next")),
    [complete, goTo, page, pageCount],
  );
  const back = useCallback(() => goTo(page - 1, "back"), [goTo, page]);

  // A screen that can only be swiped is a screen a desktop and a keyboard cannot use.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      // The picker is over this and has its own Escape; a page turning behind it would
      // be a page nobody saw turn.
      if (picking) return;
      if (event.key === "ArrowRight") forward();
      else if (event.key === "ArrowLeft") back();
      else if (event.key === "Escape") leave();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [forward, back, leave, picking]);

  const drag = useRef<{ x: number; y: number } | null>(null);

  function onPointerDown(event: React.PointerEvent) {
    drag.current = { x: event.clientX, y: event.clientY };
  }

  function onPointerUp(event: React.PointerEvent) {
    const start = drag.current;
    drag.current = null;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    // Horizontal enough, and far enough — otherwise this was a tap on something on the
    // page, or scrolling a step too long to fit.
    if (Math.abs(dx) < SWIPE_THRESHOLD_PX || Math.abs(dx) < Math.abs(dy)) return;
    if (dx < 0) forward();
    else back();
  }

  function start(step: number, minutes: number) {
    tick();
    update((current, at) => startTimer(current, { recipeId, title, step, minutes }, at));
  }

  function stop(step: number) {
    update((current) => stopTimer(current, recipeId, step));
  }

  // This recipe's own first, in the order they were started, then everybody else's — a
  // step past the end of this recipe is a timer from before it was edited, and is not
  // drawn as though it were one of these steps.
  const own = kitchen.timers.filter((timer) => timer.recipeId === recipeId && timer.step < steps.length);
  const others = kitchen.timers.filter((timer) => timer.recipeId !== recipeId);
  const otherCooks = kitchen.cooks.filter((cook) => cook.recipeId !== recipeId);

  if (!mounted || typeof document === "undefined") return null;

  const step = page > 0 && page <= steps.length ? steps[page - 1] : null;
  const isLastStep = page === pageCount - 1;
  // A recipe with no steps at all (a reel with nothing written down) has only the mise
  // en place, so that one page is both the first and the last.
  const progress = pageCount > 1 ? page / (pageCount - 1) : 1;

  return createPortal(
    <div
      data-ready="true"
      role="dialog"
      aria-modal="true"
      aria-label={say(RECIPES.cookingTitle, { title })}
      className="fixed inset-0 z-50 flex flex-col bg-[var(--page)]"
    >
      <header className="shrink-0 border-b border-[var(--accent-line)] bg-[var(--band)] pt-[env(safe-area-inset-top)]">
        <div className="flex items-center gap-3 px-[max(1rem,env(safe-area-inset-left))] py-3 pr-[max(1rem,env(safe-area-inset-right))]">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{title}</p>
            <p className="text-xs text-slate-500">
              {page === 0
                ? say(RECIPES.ingredientsHeading)
                : say(RECIPES.stepOfTotal, { number: page, total: steps.length })}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPicking(true)}
            aria-label={say(RECIPES.cookAnother)}
            className="press-icon shrink-0 rounded-lg p-2 text-slate-400 hover:bg-slate-200 hover:text-slate-900"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M12 5v14M5 12h14" strokeLinecap="round" />
            </svg>
          </button>
          <Link
            href={recipeHref}
            aria-label={say(APP.close)}
            className="press-icon shrink-0 rounded-lg p-2 text-slate-400 hover:bg-slate-200 hover:text-slate-900"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
            </svg>
          </Link>
        </div>

        {otherCooks.length > 0 && (
          <nav
            aria-label={say(RECIPES.onTheStove)}
            className="flex gap-2 overflow-x-auto px-[max(1rem,env(safe-area-inset-left))] pb-2.5 pr-[max(1rem,env(safe-area-inset-right))]"
          >
            <span
              aria-current="page"
              className="max-w-[45%] shrink-0 truncate rounded-full bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white"
            >
              {title}
            </span>
            {otherCooks.map((cook) => {
              // Its nearest timer, so a glance at the tabs says which pan needs looking at.
              const soonest = Math.min(
                ...kitchen.timers.filter((timer) => timer.recipeId === cook.recipeId).map((timer) => timer.endsAt),
              );
              const remaining = (soonest - now) / 1000;
              return (
                <span
                  key={cook.recipeId}
                  className="flex max-w-[45%] shrink-0 items-center rounded-full bg-white text-xs font-medium text-slate-700 ring-1 ring-slate-200"
                >
                  <Link
                    href={cookHref(kitchen, cook.recipeId)}
                    replace
                    className="press-button min-w-0 truncate py-1.5 pl-3"
                  >
                    {cook.title}
                    {Number.isFinite(soonest) && (
                      <span className={`tabular-nums ${remaining <= 0 ? "text-emerald-700" : "text-slate-500"}`}>
                        {" · "}
                        {remaining <= 0 ? say(RECIPES.timerDone) : clockLabel(remaining)}
                      </span>
                    )}
                  </Link>
                  <button
                    type="button"
                    aria-label={say(RECIPES.stopCooking, { title: cook.title })}
                    onClick={() => update((current) => finishCook(current, cook.recipeId))}
                    className="press-icon shrink-0 rounded-full p-1.5 pr-2 text-slate-400 hover:text-slate-900"
                  >
                    <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
                      <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
                    </svg>
                  </button>
                </span>
              );
            })}
          </nav>
        )}

        {/* The same number is in words above it, so this is decoration — but decoration
            that has to be honest, hence `data-progress`. */}
        <div aria-hidden="true" className="h-1 w-full bg-[var(--band)]">
          <div
            data-progress={progress}
            className="h-full bg-[var(--accent)] transition-[width] duration-300"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
      </header>

      {own.length + others.length > 0 && (
        <div className="flex shrink-0 flex-wrap gap-2 border-b border-slate-200 bg-white px-4 py-2">
          {/* This recipe's own stop when pressed, as they always have; another recipe's
              is a way over to it — to the step the timer is for — where pressing it stops
              it. */}
          {[...own, ...others].map((timer) => {
            const remaining = (timer.endsAt - now) / 1000;
            const finished = remaining <= 0;
            const step = say(RECIPES.stepNumber, { number: timer.step + 1 });
            const mine = timer.recipeId === recipeId;
            const label = mine || !timer.title ? step : say(RECIPES.timerOf, { title: timer.title, step });
            const className = `press-button max-w-full truncate rounded-full px-3 py-1 text-xs font-medium tabular-nums ${
              finished ? "bg-emerald-600 text-white" : mine ? "accent-tint-bg text-slate-700" : "bg-slate-100 text-slate-700"
            }`;
            const text = (
              <>
                {label} · {finished ? say(RECIPES.timerDone) : clockLabel(remaining)}
              </>
            );
            return mine ? (
              <button key={`${timer.recipeId}:${timer.step}`} type="button" onClick={() => stop(timer.step)} className={className}>
                {text}
              </button>
            ) : (
              <Link
                key={`${timer.recipeId}:${timer.step}`}
                href={cookHref(kitchen, timer.recipeId)}
                replace
                onClick={() => update((current) => turnCook(current, timer.recipeId, timer.step + 1))}
                className={className}
              >
                {text}
              </Link>
            );
          })}
          {pushOffer !== "hidden" && own.length > 0 && (
            <p className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
              <span>{say(RECIPES.timerPushOffer)}</span>
              <button
                type="button"
                onClick={enablePush}
                disabled={pushOffer === "busy"}
                className="press-text tap-inline font-medium text-[var(--accent)] underline-offset-2 hover:underline disabled:opacity-60"
              >
                {say(RECIPES.timerPushTurnOn)}
              </button>
            </p>
          )}
        </div>
      )}

      {/* `touch-pan-y` leaves vertical scrolling to the browser: a step longer than the
          screen still scrolls, and only a sideways drag turns the page. The key is what
          replays the turn — an animation runs on mount, not on a class changing. */}
      <main
        key={page}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        className={`min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain px-[max(1.25rem,env(safe-area-inset-left))] py-6 pr-[max(1.25rem,env(safe-area-inset-right))] ${
          turn === "next"
            ? "animate-page-turn-next"
            : turn === "back"
              ? "animate-page-turn-back"
              : ""
        }`}
      >
        {page === 0 && (
          <MiseEnPlace
            title={title}
            ingredients={ingredients}
            times={times}
            servings={servings}
            prepared={prepared}
            recipeId={recipeId}
            prepareAction={prepareAction}
            hasSteps={steps.length > 0}
            language={language}
          />
        )}

        {step && (
          <StepPage
            number={page}
            step={step}
            running={own.some((timer) => timer.step === page - 1)}
            onStartTimer={(minutes) => start(page - 1, minutes)}
            onEdit={editStepAction && (() => setEditing(page - 1))}
            language={language}
          />
        )}
      </main>

      <footer className="flex shrink-0 items-center gap-3 border-t border-slate-200 bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <Button variant="secondary" onClick={page === 0 ? leave : back} className="flex-1">
          {page === 0 ? say(APP.close) : say(RECIPES.backButton)}
        </Button>
        <Button onClick={forward} className="flex-[2]">
          {page === 0 && !isLastStep
            ? say(RECIPES.start)
            : isLastStep
              ? say(RECIPES.complete)
              : say(RECIPES.next)}
        </Button>
      </footer>

      {editStepAction && (
        <StepEditor
          index={editing}
          step={editing === null ? undefined : steps[editing]}
          ingredients={ingredients}
          recipeId={recipeId}
          action={editStepAction}
          onClose={() => setEditing(null)}
          language={language}
        />
      )}

      <CookPicker
        open={picking}
        onClose={() => setPicking(false)}
        currentId={recipeId}
        cooking={otherCooks.map((cook) => ({ id: cook.recipeId, title: cook.title }))}
        tonightId={tonightId}
        recipes={recipes}
        onPick={switchTo}
      />
    </div>,
    document.body,
  );
}

/** The page before the cooking: everything that has to be out on the counter. */
function MiseEnPlace({
  title,
  ingredients,
  prepared,
  recipeId,
  prepareAction,
  hasSteps,
  language,
  times,
  servings,
}: {
  title: string;
  ingredients: string[];
  times: number;
  servings: number | null;
  prepared: boolean;
  recipeId: string;
  prepareAction: FormAction | null;
  hasSteps: boolean;
  language: HomeLanguage;
}) {
  const say = sayIn(language);

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-2xl font-semibold tracking-tight break-words">{title}</h1>
      <h2 className="mt-6 mb-3 text-sm font-semibold text-slate-500 uppercase">
        {say(RECIPES.ingredientsHeading)}
        {(times !== 1 || servings !== null) && (
          <span data-testid="cook-portions" className="font-normal normal-case">
            {" · "}
            {timesLabel(times)}
            {servings !== null && ` · ${say(RECIPES.portions, { count: portionsFor(servings, times)! })}`}
          </span>
        )}
      </h2>
      {ingredients.length === 0 ? (
        <p className="text-sm text-slate-500">{say(RECIPES.noneListed)}</p>
      ) : (
        <ul className="space-y-2 text-base">
          {ingredients.map((line, index) => (
            <li key={index} className="flex gap-2.5">
              <span className="text-slate-400">·</span>
              {line}
            </li>
          ))}
        </ul>
      )}

      {hasSteps && prepareAction && (
        <PrepareOffer
          recipeId={recipeId}
          action={prepareAction}
          notice={say(prepared ? RECIPES.redoGuideNotice : RECIPES.notPreparedNotice)}
          label={say(prepared ? RECIPES.redoGuide : RECIPES.prepareSteps)}
          language={language}
        />
      )}
    </div>
  );
}

/**
 * What a recipe written before action mode existed is offered, the second chance for one
 * saved while the reader was down — and, for one already prepared, "make the guide
 * again", for when the reader got the steps wrong. The same reading either way
 * (`prepareRecipeSteps`); only the words differ.
 *
 * It says what it would do rather than simply doing it: this rewrites the recipe's own
 * steps, which is not something to take on a cook's behalf because they opened a screen.
 */
function PrepareOffer({
  recipeId,
  action,
  notice,
  label,
  language,
}: {
  recipeId: string;
  action: FormAction;
  notice: string;
  label: string;
  language: HomeLanguage;
}) {
  const { state, pending, handleSubmit } = useFormAction(action);
  const say = sayIn(language);

  return (
    <form onSubmit={handleSubmit} className="mt-8 rounded-xl border border-dashed border-slate-300 p-4">
      <p className="text-sm text-slate-600">{notice}</p>
      <input type="hidden" name="recipeId" value={recipeId} />
      <Button type="submit" variant="secondary" disabled={pending} aria-busy={pending} className="mt-3">
        {pending ? say(RECIPES.preparing) : label}
      </Button>
      {state?.ok === false && (
        <p role="alert" className="mt-2 text-sm text-red-600">
          {state.error}
        </p>
      )}
    </form>
  );
}

/** One step, and only what it needs. */
function StepPage({
  number,
  step,
  running,
  onStartTimer,
  onEdit,
  language,
}: {
  number: number;
  step: CookStep;
  running: boolean;
  onStartTimer: (minutes: number) => void;
  /** Null where the recipe is not this home's to correct. */
  onEdit: (() => void) | null;
  language: HomeLanguage;
}) {
  const say = sayIn(language);

  return (
    <div className="mx-auto max-w-xl">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-[var(--accent)]">{say(RECIPES.stepNumber, { number })}</p>
        {onEdit && (
          <button
            type="button"
            onClick={onEdit}
            className="press-button -my-1 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {say(RECIPES.editStep)}
          </button>
        )}
      </div>
      <p className="mt-3 text-xl leading-relaxed break-words">{step.text}</p>

      {step.minutes !== null && (
        <button
          type="button"
          onClick={() => onStartTimer(step.minutes as number)}
          className="press-button accent-tint-ring mt-5 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <circle cx="12" cy="13" r="8" />
            <path d="M12 9v4l2.5 2M9 2h6" strokeLinecap="round" />
          </svg>
          {say(running ? RECIPES.restartTimer : RECIPES.startTimer, {
            time: timeLabel(step.minutes, language) ?? "",
          })}
        </button>
      )}

      {/* A step that uses nothing says nothing: an empty heading reading "none" is a
          line a cook has to read to find out it was not worth reading. */}
      {step.ingredients.length > 0 && (
        <div className="accent-tint-bg mt-7 rounded-xl p-4">
          <h2 className="mb-2.5 text-xs font-semibold text-slate-500 uppercase">
            {say(RECIPES.forThisStep)}
          </h2>
          <ul className="space-y-1.5 text-base">
            {step.ingredients.map((line, index) => (
              <li key={index} className="flex gap-2.5">
                <span className="text-slate-400">·</span>
                {line}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * One step corrected by hand: its text, which of the recipe's ingredients it uses, and its
 * timer. Saved without the reader (`editCookStep`) — for the step the AI got wrong, where
 * reading the whole recipe again is not the fix.
 *
 * Every ingredient is offered as a chip to tick, labelled as the guide shows it (scaled,
 * where it is being made more than once); what is sent is its position, which is what the
 * breakdown stores.
 */
function StepEditor({
  index,
  step,
  ingredients,
  recipeId,
  action,
  onClose,
  language,
}: {
  index: number | null;
  step: CookStep | undefined;
  ingredients: string[];
  recipeId: string;
  action: FormAction;
  onClose: () => void;
  language: HomeLanguage;
}) {
  const say = sayIn(language);
  // The last step shown, kept while the sheet animates away, so it does not empty first.
  const [shown, setShown] = useState<{ index: number; step: CookStep } | null>(null);
  if (index !== null && step && (shown?.index !== index || shown.step !== step)) setShown({ index, step });

  return (
    <Modal
      open={index !== null}
      onClose={onClose}
      title={shown ? say(RECIPES.editStepTitle, { number: shown.index + 1 }) : say(RECIPES.editStep)}
    >
      {shown && (
        <DialogForm
          key={shown.index}
          action={action}
          submitLabel={say(RECIPES.saveStep)}
          onDone={onClose}
          onCancel={onClose}
        >
          <input type="hidden" name="recipeId" value={recipeId} />
          <input type="hidden" name={STEP_FIELD} value={shown.index} />
          <div className="space-y-1">
            <Label htmlFor="step-text">{say(RECIPES.stepTextField)}</Label>
            <Textarea id="step-text" name={STEP_TEXT_FIELD} rows={4} required defaultValue={shown.step.text} />
          </div>
          {ingredients.length > 0 && (
            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm font-medium">{say(RECIPES.stepUsesField)}</legend>
              <div className="flex flex-wrap gap-2">
                {ingredients.map((line, position) => (
                  <label key={position} className="press-button relative cursor-pointer">
                    <input
                      type="checkbox"
                      name={STEP_USES_FIELD}
                      value={position}
                      defaultChecked={shown.step.uses.includes(position)}
                      className="peer sr-only"
                    />
                    <span className="block rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors duration-(--dur-quick) peer-checked:border-slate-900 peer-checked:bg-slate-900 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-slate-400 peer-focus-visible:ring-offset-2">
                      {line}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <div className="space-y-1">
            <Label htmlFor="step-minutes">{say(RECIPES.stepMinutesField)}</Label>
            <Input
              id="step-minutes"
              name={STEP_MINUTES_FIELD}
              type="number"
              min={1}
              max={MAX_STEP_MINUTES}
              inputMode="numeric"
              defaultValue={shown.step.minutes ?? ""}
            />
            <p className="text-xs text-slate-500">{say(RECIPES.stepMinutesHint)}</p>
          </div>
        </DialogForm>
      )}
    </Modal>
  );
}
