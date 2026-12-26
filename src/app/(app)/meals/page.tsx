import { requireHomeUser } from "@/lib/auth";
import { homeDb } from "@/lib/home-db";
import { recipeReach } from "@/lib/recipe-sharing";
import { planMeal, resetMealWeek } from "@/app/actions/meals";
import { addMealPlanIngredients } from "@/app/actions/lists";
import { Badge, ButtonLink, Card, PageHeader } from "@/components/ui";
import { AddToListMenu } from "@/components/add-to-list-menu";
import { ConfirmButton } from "@/components/confirm-button";
import { PhotoThumb } from "@/components/photo";
import { MealWeek } from "@/components/meal-week";
import type { PlanGroup, PlanOption } from "@/components/meal-picker";
import {
  PLAN_NOTHING,
  PLAN_OUT,
  dayAndMonth,
  leftoversChoice,
  leftoversHeading,
  leftoversLabel,
  nothingPlannedLabel,
  outLabel,
  weekLabel,
  weekdayName,
} from "@/lib/meals";
import { stockedKeys } from "@/lib/pantry-stock";
import {
  ingredientKeys,
  isSuggestible,
  rankByOverlap,
  staplesOf,
  suggestionReason,
  type MealSuggestion,
  type SuggestionCandidate,
} from "@/lib/meal-suggestions";
import {
  nextWeekStart,
  previousWeekStart,
  todayInZone,
  mealWeekStartInZone,
  mealWeekStartOn,
  weekDays,
} from "@/lib/time";
import type { HomeLanguage } from "@prisma/client";
import { sayIn } from "@/lib/copy/say";
import { MEALS } from "@/lib/copy/meals";

/** What the week's rows are drawn from: one day, and whatever has been decided about it. */
type PlannedDay = {
  date: string;
  /**
   * Present only where a row exists. Inside it, a recipe is the cooking, a `leftoverOf`
   * is the earlier day being eaten again, and neither is the night out.
   */
  plan?: {
    leftoverOf: string | null;
    recipe: { id: string; title: string; photoId: string | null } | null;
  };
};

/** The meal a leftovers day is living off, or null where its pointer reaches nothing. */
type Source = { day: string; title: string; photoId: string | null } | null;

/**
 * How many recipes the "Recently planned" group names, and how far back the rows are
 * read to find them.
 *
 * Six is a group somebody reads rather than scrolls, and forty days of plans is deep
 * enough to hold six distinct meals in any household that cooks at all — while staying
 * one bounded query rather than the whole of a home's history.
 */
const RECENT_COUNT = 6;
const RECENT_LOOKBACK = 40;

/**
 * The week the page is showing.
 *
 * `?week=` is read through `mealWeekStartOn`, which answers with the Sunday of a real week or
 * with nothing at all — so a mistyped address, or a bookmark from a week that never
 * existed, lands on this week rather than on seven days of arithmetic nobody can read.
 * Normalised rather than rejected: a link to any day of a week is a link to that week.
 */
function askedWeek(asked: string | undefined, now: Date) {
  return (asked && mealWeekStartOn(asked)) || mealWeekStartInZone(now);
}

/** The face of one row: the picture and the words, whichever of the four states it is in. */
function DayFace({
  day,
  today,
  plan,
  source,
  language,
}: {
  day: string;
  today: string;
  plan: PlannedDay["plan"];
  source: Source;
  language: HomeLanguage;
}) {
  const say = sayIn(language);
  const recipe = plan?.recipe ?? null;
  // A leftovers day wears the picture of what is being eaten, because that is what is
  // being eaten. It is the same meal a second time, not a different kind of evening.
  const photoId = recipe?.photoId ?? source?.photoId ?? null;
  // Whether there is a dish to depict at all: cooking a recipe, or living off one
  // earlier in the week. A day with neither gets the plain kept-space box below, never
  // the recipe glyph — that glyph means "a recipe with no picture", and eating out or
  // nothing planned is not that.
  const isCooking = !!recipe || !!plan?.leftoverOf;

  return (
    <>
      {/* Decorative: the recipe's own name is right beside it. A day with nothing on it
          keeps the space, so the seven rows read as a week rather than as a ragged list. */}
      {photoId ? (
        <PhotoThumb photoId={photoId} alt="" className="h-12 w-12" />
      ) : isCooking ? (
        // eslint-disable-next-line no-restricted-syntax -- `placeholder` picks a PhotoKind glyph, not copy.
        <PhotoThumb photoId={null} alt="" className="h-12 w-12" placeholder="recipe" />
      ) : (
        <div aria-hidden="true" className="h-12 w-12 shrink-0 rounded-xl bg-slate-100" />
      )}

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-medium">{weekdayName(day, language)}</p>
          <span className="text-xs text-slate-500">{dayAndMonth(day, language)}</span>
          {day === today && <Badge>{say(MEALS.today)}</Badge>}
        </div>
        {/* Four states, four sentences. "Nothing planned" is grey because it is the
            absence of an answer rather than an answer, which is also how it is stored. */}
        {recipe ? (
          <p className="mt-0.5 truncate text-sm text-slate-600">{recipe.title}</p>
        ) : plan?.leftoverOf ? (
          <p className="mt-0.5 truncate text-sm text-slate-600">{leftoversLabel(source, language)}</p>
        ) : plan ? (
          <p className="mt-0.5 text-sm text-slate-600">{outLabel(language)}</p>
        ) : (
          <p className="mt-0.5 text-sm text-slate-400">{nothingPlannedLabel(language)}</p>
        )}
      </div>
    </>
  );
}

export default async function MealsPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string }>;
}) {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const now = new Date();
  const today = todayInZone(now);

  const week = askedWeek((await searchParams).week, now);
  const days = weekDays(week);
  const thisWeek = mealWeekStartInZone(now);

  const db = homeDb(user.homeId);

  // The day before the week (a Saturday, since the meal plan's week opens on Sunday),
  // fetched alongside the week itself: a week that could not see the day before it would
  // be the one week in seven where the leftovers offer disappeared.
  const dayBefore = weekDays(previousWeekStart(week))[6]!;

  const [plans, recipes, recentPlans, shoppingLists, stocked] = await Promise.all([
    // Seven days by name rather than a range: the week is seven calendar days in the
    // home's own zone, and comparing strings is what the column is stored as text for.
    db.mealPlan.findMany({
      where: { date: { in: [dayBefore, ...days] } },
      select: {
        date: true,
        leftoverOf: true,
        times: true,
        // Read as an include on a query that went through homeDb, and `photoId` only —
        // never `photo: true`, which would pull both copies of every picture's bytes
        // into a page that needs a URL.
        recipe: { select: { id: true, title: true, photoId: true } },
      },
    }),
    // Alphabetical, because the picker's last group is a list somebody is looking a name
    // up in. `ingredients` rides along for the ranking and the search box both: it is the
    // recipe's own text and not its picture, so the whole home's worth of it is a page of
    // words.
    recipeReach(user.homeId).findMany({
      orderBy: { title: "asc" },
      select: {
        id: true,
        title: true,
        description: true,
        photoId: true,
        ingredients: true,
        categories: {
          where: { category: { homeId: user.homeId } },
          select: { category: { select: { excludeFromSuggestion: true } } },
        },
      },
    }),
    // What the household has actually been cooking, most recent first. A home keeps ten
    // recipes in rotation out of however many it has saved, so this is the group that
    // means most of the picks never reach the search box. Bounded rather than the whole
    // history: what is wanted is the top of it, and RECENT_LOOKBACK rows is more than
    // enough to find RECENT_COUNT distinct meals.
    db.mealPlan.findMany({
      // Strictly before the week on screen: a plan for next month is not something the
      // household has *been* cooking, and ordered by date it would sit at the top of a
      // group whose whole claim is recency.
      where: { recipeId: { not: null }, date: { lt: week } },
      orderBy: { date: "desc" },
      take: RECENT_LOOKBACK,
      select: { date: true, recipeId: true },
    }),
    // The home's lists that track amounts, for the "Add to list" menu — the same
    // filtering the recipe page's own menu uses, and for the same reason: an ingredient
    // line is a quantity, and a list that ignores amounts has nowhere to put it.
    db.list.findMany({
      where: { trackAmounts: true },
      orderBy: { title: "asc" },
      select: { id: true, title: true, _count: { select: { items: { where: { done: false } } } } },
    }),
    // What the household keeps in. It is read here for the ranking below, which counts
    // an ingredient as shared only where sharing it says something — see
    // `weekSuggestions`.
    stockedKeys(user.homeId),
  ]);

  const planned = new Map(plans.map((plan) => [plan.date, plan]));

  /** What a leftovers day is living off, looked up among the rows already fetched. */
  const sourceOf = (plan: PlannedDay["plan"]): Source => {
    const from = plan?.leftoverOf ? planned.get(plan.leftoverOf) : undefined;
    return from?.recipe
      ? { day: plan!.leftoverOf!, title: from.recipe.title, photoId: from.recipe.photoId }
      : null;
  };

  /**
   * The cooked days a given day may say it is the leftovers of: earlier, and cooking.
   *
   * Offered per day rather than once for the week, because "earlier" is different for
   * every row — and a Thursday offering to be the leftovers of Friday is an option whose
   * only outcome is the action refusing it.
   */
  const leftoversFor = (day: string): PlanOption[] =>
    [dayBefore, ...days]
      .filter((other) => other < day && planned.get(other)?.recipe)
      .map((other) => ({
        value: leftoversChoice(other),
        label: leftoversLabel(
          { day: other, title: planned.get(other)!.recipe!.title },
          user.homeLanguage,
        ),
        photoId: planned.get(other)!.recipe!.photoId,
      }));

  /**
   * The three recipes that share most with what the week is already buying.
   *
   * Worked out once for the whole week rather than per day: the basket is the week's, so
   * every empty day is being asked the same question. It answers differently as the week
   * fills — planning Tuesday re-ranks what Wednesday is offered, which is the sequence a
   * cook would go through anyway, without anything being decided on their behalf.
   */
  const suggestions = weekSuggestions(
    recipes,
    // The week's own cooking, not the Sunday fetched beside it: that day belongs to the
    // shop before this one, and counting it would have the week sharing with a basket
    // nobody is going to buy again.
    days.map((day) => planned.get(day)?.recipe?.id).filter((id) => id !== undefined),
    stocked,
  );

  const byId = new Map(recipes.map((recipe) => [recipe.id, recipe]));

  /** A recipe as a row: its picture, and everything the search box should read. */
  const recipeOption = (recipe: (typeof recipes)[number], note?: string): PlanOption => ({
    value: recipe.id,
    label: recipe.title,
    photoId: recipe.photoId,
    note,
    searchText: `${recipe.description ?? ""}\n${recipe.ingredients}`,
  });

  /**
   * The recipes the household has cooked most recently, each named once.
   *
   * The rows arrive newest first, so the first time a recipe is seen is the last time it
   * was cooked — which is both the order this group wants and the date it shows.
   */
  const recent: PlanOption[] = [];
  const seenRecently = new Set<string>();
  for (const plan of recentPlans) {
    if (recent.length >= RECENT_COUNT) break;
    const recipe = plan.recipeId ? byId.get(plan.recipeId) : undefined;
    if (!recipe || seenRecently.has(recipe.id)) continue;
    seenRecently.add(recipe.id);
    recent.push(
      recipeOption(recipe, say(MEALS.lastPlanned, { day: dayAndMonth(plan.date, user.homeLanguage) })),
    );
  }

  /**
   * Everything one day can be set to, in the order the sheet offers it.
   *
   * The groups are a **partition**: a recipe is claimed by the first one that wants it
   * and does not appear again below, so nothing is offered twice. The two at the top are
   * always drawn — an evening out is one press and must not be somewhere a household has
   * to search for.
   */
  const groupsFor = (day: string): PlanGroup[] => {
    const empty = !planned.get(day);
    // Offered only where there is nothing planned yet: a suggestion beside a decision
    // already made is a page arguing with the household.
    const suggested = empty ? suggestions : [];
    const claimed = new Set<string>();
    // A recipe filed only under excluded headings is not offered anywhere in the picker —
    // except the one this day already holds, because the chosen row always survives.
    const current = planned.get(day)?.recipe?.id;
    const offered = (option: PlanOption) =>
      option.value === current || isSuggestible(byId.get(option.value)!);

    const take = (options: PlanOption[]) => {
      const kept = options.filter((option) => !claimed.has(option.value));
      for (const option of kept) claimed.add(option.value);
      return kept;
    };

    return [
      {
        heading: null,
        options: [
          { value: PLAN_NOTHING, label: nothingPlannedLabel(user.homeLanguage) },
          { value: PLAN_OUT, label: outLabel(user.homeLanguage) },
        ],
      },
      { heading: leftoversHeading(user.homeLanguage), options: leftoversFor(day) },
      {
        heading: say(MEALS.suggested),
        options: take(
          suggested.map((suggestion) =>
            recipeOption(byId.get(suggestion.recipeId)!, suggestionReason(suggestion, user.homeLanguage)),
          ),
        ),
      },
      { heading: say(MEALS.recentlyPlanned), options: take(recent.filter(offered)) },
      { heading: say(MEALS.allRecipes), options: take(recipes.map((recipe) => recipeOption(recipe)).filter(offered)) },
    ].filter((group) => group.options.length > 0);
  };

  return (
    <>
      <PageHeader
        title={say(MEALS.title)}
        description={say(MEALS.description)}
        action={
          // Only where there is something cooking this week to shop for — a control
          // that would only ever answer "nothing is being cooked this week yet" is a
          // control offering to fail, the same reason the recipe page's own menu is
          // conditional on having ingredients at all.
          days.some((day) => planned.get(day)?.recipe) && (
            <AddToListMenu
              action={addMealPlanIngredients}
              extraData={{ week }}
              lists={shoppingLists.map((list) => ({
                id: list.id,
                title: list.title,
                open: list._count.items,
              }))}
            />
          )
        }
      />

      {/* The week, and the way to the ones either side of it. Links rather than buttons:
          a week is a place, so it can be shared, bookmarked and reached with the back
          arrow — which is also what lets the whole page stay on the server. */}
      <nav aria-label={say(MEALS.weekAria)} className="mb-4 flex items-center justify-between gap-2">
        <ButtonLink
          href={`/meals?week=${previousWeekStart(week)}`}
          variant="secondary"
          aria-label={say(MEALS.previousWeek)}
        >
          ‹
        </ButtonLink>

        <div className="min-w-0 text-center">
          <p className="truncate text-sm font-medium">{weekLabel(days, user.homeLanguage)}</p>
          <div className="mt-0.5 flex items-center justify-center gap-2">
            {/* Only away from the live week: a link back to where you already are is
                furniture, and it is the one link here whose target is not relative. */}
            {week !== thisWeek && (
              <ButtonLink href="/meals" variant="info" className="px-2 py-1 text-xs">
                {say(MEALS.backToThisWeek)}
              </ButtonLink>
            )}
            {/* Only where there is something to clear — a reset that would do nothing is
                a button offering to fail. */}
            {days.some((day) => planned.has(day)) && (
              <form action={resetMealWeek}>
                <input type="hidden" name="week" value={week} />
                <ConfirmButton
                  title={say(MEALS.resetWeekTitle)}
                  confirmLabel={say(MEALS.resetWeek)}
                  message={say(MEALS.resetWeekMessage, { week: weekLabel(days, user.homeLanguage) })}
                  triggerVariant="danger"
                  triggerClassName="px-2 py-1 text-xs"
                >
                  {say(MEALS.resetWeek)}
                </ConfirmButton>
              </form>
            )}
          </div>
        </div>

        <ButtonLink
          href={`/meals?week=${nextWeekStart(week)}`}
          variant="secondary"
          aria-label={say(MEALS.nextWeek)}
        >
          ›
        </ButtonLink>
      </nav>

      <MealWeek
        action={planMeal}
        days={days.map((day) => ({
          date: day,
          title: `${weekdayName(day, user.homeLanguage)} ${dayAndMonth(day, user.homeLanguage)}`,
          selected: planSelection(planned.get(day)),
          times: planned.get(day)?.times ?? 1,
          groups: groupsFor(day),
          highlighted: day === today,
          // A day already lived through is read-only: there is nothing left to plan for
          // an evening that has already happened.
          disabled: day < today,
          face: (
            <DayFace
              day={day}
              today={today}
              plan={planned.get(day)}
              source={sourceOf(planned.get(day))}
              language={user.homeLanguage}
            />
          ),
        }))}
      />

      {recipes.length === 0 && (
        <Card className="mt-6 text-sm text-slate-500">{say(MEALS.noRecipesYet)}</Card>
      )}
    </>
  );
}

/**
 * What the picker opens on: the recipe that is planned, the day being eaten again, the
 * night out, or nothing.
 *
 * The states of the row read back as the values of one field, which is the whole reason
 * the row is shaped the way it is. `recipeId` is asked first, so a row that somehow held
 * both columns opens on the meal it names rather than on a pointer.
 */
function planSelection(plan: PlannedDay["plan"] | undefined) {
  if (!plan) return "";
  if (plan.recipe) return plan.recipe.id;
  return plan.leftoverOf ? leftoversChoice(plan.leftoverOf) : PLAN_OUT;
}

/**
 * The shortlist an empty day is offered, from the week's own cooking.
 *
 * Every recipe in the home is weighed for staples — what a household cooks is the best
 * description of its cupboard there is, short of the pantry it keeps by hand — while
 * only the ones not already on the week,
 * and not filed only under headings its admins excluded, can be offered. The exclusion
 * is `isSuggestible`, the same rule the dashboard's "Find new" asks as a `where`.
 */
function weekSuggestions(
  recipes: (SuggestionCandidate & {
    categories: { category: { excludeFromSuggestion: boolean } }[];
  })[],
  cookingIds: string[],
  stocked: Set<string>,
): MealSuggestion[] {
  const cooking = new Set(cookingIds);

  const basket = new Set<string>();
  for (const recipe of recipes) {
    if (!cooking.has(recipe.id)) continue;
    for (const key of ingredientKeys(recipe.ingredients)) basket.add(key);
  }

  return rankByOverlap({
    candidates: recipes.filter(
      (recipe) =>
        !cooking.has(recipe.id) && isSuggestible(recipe),
    ),
    basket,
    // The derived staples and the declared ones together. `staplesOf` exists so a
    // household need not keep a list of its own cupboard for the suggestions to be worth
    // reading — but a home that keeps one anyway has said something better than any
    // inference from its recipes, and an ingredient nobody is buying either way cannot
    // be what two dinners have in common.
    staples: new Set([...staplesOf(recipes), ...stocked]),
  });
}
