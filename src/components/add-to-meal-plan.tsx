"use client";

import { useEffect, useState, useTransition } from "react";
import { MenuItem } from "@/components/context-menu";
import { ItemMenu } from "@/components/item-menu";
import { Modal, ModalBody } from "@/components/modal";
import { useSnackbar } from "@/components/snackbar";
import { planMeal, upcomingMealDays, type UpcomingMealDay } from "@/app/actions/meals";
import { tick } from "@/lib/haptics";
import { PLAN_FIELD, dayAndMonth, weekdayName } from "@/lib/meals";
import { useLanguage } from "@/components/language-provider";
import { sayIn } from "@/lib/copy/say";
import { MEALS } from "@/lib/copy/meals";

/** "Add to meal plan" in a recipe's three dots; the sheet it opens is drawn beside the menu. */
export function AddToMealPlanMenuItem({ onSelect }: { onSelect: () => void }) {
  const say = sayIn(useLanguage());
  return (
    <MenuItem icon="clock" onSelect={onSelect}>
      {say(MEALS.addToMealPlan)}
    </MenuItem>
  );
}

/**
 * Asks which day a recipe goes on: the next fortnight, each day saying what it already
 * holds, so choosing a planned day is choosing to replace it with the household's eyes
 * open. The days are fetched when the sheet opens — the plan may have changed on the
 * other phone since the page was drawn — and the press goes through `planMeal`, the same
 * write `/meals` makes, so the two cannot disagree about what a planned day is.
 */
export function MealPlanDaySheet({
  recipeId,
  open,
  onClose,
}: {
  recipeId: string;
  open: boolean;
  onClose: () => void;
}) {
  const language = useLanguage();
  const say = sayIn(language);
  const notify = useSnackbar();
  const [days, setDays] = useState<UpcomingMealDay[] | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    let current = true;
    setDays(null);
    upcomingMealDays().then((answer) => {
      if (current) setDays(answer);
    });
    return () => {
      current = false;
    };
  }, [open]);

  const dayName = (date: string, index: number) =>
    index === 0 ? say(MEALS.today) : index === 1 ? say(MEALS.tomorrow) : weekdayName(date, language);

  function choose(date: string, index: number) {
    if (saving) return;
    tick();
    setSaving(date);
    const data = new FormData();
    data.set("date", date);
    data.set(PLAN_FIELD, recipeId);
    startTransition(async () => {
      const result = await planMeal(undefined, data);
      setSaving(null);
      if (result && !result.ok) {
        notify(result.error, "error");
        return;
      }
      notify(say(MEALS.addedToDay, { day: dayName(date, index).toLowerCase() }));
      onClose();
    });
  }

  return (
    <Modal open={open} onClose={onClose} title={say(MEALS.whichDay)} size="drawer">
      <ModalBody>
        {days === null ? (
          <div className="space-y-2" aria-hidden>
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="h-14 rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : (
          <ul className="-mx-2 divide-y divide-slate-100">
            {days.map((day, index) => (
              <li key={day.date}>
                <button
                  type="button"
                  onClick={() => choose(day.date, index)}
                  disabled={saving !== null}
                  className="press-card flex min-h-14 w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left disabled:opacity-60"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-slate-900 first-letter:uppercase">
                      {dayName(day.date, index)}
                      <span className="ml-2 text-sm font-normal text-slate-500">
                        {dayAndMonth(day.date, language)}
                      </span>
                    </span>
                    <span className="block truncate text-sm text-slate-500">
                      {plannedLabel(day.planned, say)}
                    </span>
                  </span>
                  {saving === day.date && (
                    <span className="h-4 w-4 shrink-0 rounded-full border-2 border-[var(--accent)] border-t-transparent motion-safe:animate-spin" />
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </ModalBody>
    </Modal>
  );
}

function plannedLabel(planned: UpcomingMealDay["planned"], say: ReturnType<typeof sayIn>) {
  if (!planned) return say(MEALS.nothingPlanned);
  if (planned.kind === "recipe") return planned.title;
  return planned.kind === "out" ? say(MEALS.eatingOut) : say(MEALS.leftovers);
}

/**
 * A recipe page's three dots: `ItemMenu` with "Add to meal plan" added, and its day sheet
 * drawn beside the menu rather than inside it, because the menu's panel unmounts once it
 * has closed and would take the sheet with it (see `ListMenu`).
 */
export function RecipeMenu({
  recipeId,
  ...menu
}: { recipeId: string } & Omit<React.ComponentProps<typeof ItemMenu>, "name" | "id" | "extraItems">) {
  const [planning, setPlanning] = useState(false);
  return (
    <>
      <ItemMenu
        {...menu}
        name="recipeId"
        id={recipeId}
        extraItems={<AddToMealPlanMenuItem onSelect={() => setPlanning(true)} />}
      />
      <MealPlanDaySheet recipeId={recipeId} open={planning} onClose={() => setPlanning(false)} />
    </>
  );
}
