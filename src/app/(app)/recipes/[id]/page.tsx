import { notFound } from "next/navigation";
import { requireHomeUser } from "@/lib/auth";
import { canAdministerCurrentHome } from "@/lib/access";
import { homeDb } from "@/lib/home-db";
import { recipeReach } from "@/lib/recipe-sharing";
import { sharedRecipeMenu, SharedRecipeFields } from "@/components/shared-recipe";
import { deleteRecipe, updateRecipe } from "@/app/actions/recipes";
import { addRecipeIngredients } from "@/app/actions/lists";
import { Badge, ButtonLink, Card } from "@/components/ui";
import { RecipeMenu } from "@/components/add-to-meal-plan";
import { recipeSaveOverlay, RecipeFields } from "@/components/recipe-fields";
import { PhotoBanner } from "@/components/photo";
import { safeExternalHref } from "@/lib/embed";
import { ingredientLines, instructionLines, RANDOM_PARAM, readTimes, TIMES_PARAM, timeLabel } from "@/lib/recipes";
import { CookLink, RecipeAddToList, ScaledIngredients, TimesButton, TimesProvider } from "@/components/recipe-times";
import { RandomAgain } from "@/components/random-again";
import { OtherHome } from "@/components/other-home";
import { HOME_PARAM, otherHome } from "@/lib/other-home";
import { sayIn } from "@/lib/copy/say";
import { RECIPES } from "@/lib/copy/recipes";
import { isInFormat } from "@/lib/cook";
import { ratingSummary } from "@/lib/rating";
import { RecipeRatingButton } from "@/components/recipe-rating";

/**
 * Editing a recipe runs as a server action from this page, and saving one now reads its
 * steps for action mode in the same press. The platform's default ceiling is shorter
 * than that is allowed to take.
 */
export const maxDuration = 60;

export default async function RecipePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const asked = query[TIMES_PARAM];
  const drawn = query[RANDOM_PARAM] !== undefined;
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);

  const db = homeDb(user.homeId);

  // Scoped to the caller's home and what is shared with it, so another home's id simply finds nothing —
  // indistinguishable from a record that never existed, which is the point.
  const [recipe, categories, lists] = await Promise.all([
    recipeReach(user.homeId).findUnique({
      where: { id },
      // Alphabetical, like the picker and the headings on the recipes page: the order
      // a recipe's own categories were ticked in means nothing to the next reader.
      include: {
        home: { select: { name: true } },
        shares: { select: { home: { select: { name: true } } }, orderBy: { home: { name: "asc" } } },
        categories: {
          where: { category: { homeId: user.homeId } },
          select: { category: { select: { id: true, name: true } } },
          orderBy: { category: { name: "asc" } },
        },
        // Every rating ever given, newest first: the average is asked of all of them,
        // and the newest one of this person's is what their hearts show filled.
        ratings: { select: { hearts: true, userId: true }, orderBy: { createdAt: "desc" } },
      },
    }),
    db.recipeCategory.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    /*
     * The home's lists that track amounts, for the "Add to list" menu — an ingredient
     * line is a quantity, and a list that ignores amounts has nowhere to put it.
     * Alphabetical rather than newest first: this is a chooser, and a chooser whose
     * order changes as lists are made is one you have to read every time. Only what is
     * still outstanding is counted — a list of forty ticked-off items is an empty list
     * to anybody shopping.
     */
    db.list.findMany({
      where: { trackAmounts: true },
      orderBy: { title: "asc" },
      select: { id: true, title: true, _count: { select: { items: { where: { done: false } } } } },
    }),
  ]);
  if (!recipe) {
    const elsewhere = otherHome(user, query[HOME_PARAM]);
    if (elsewhere) return <OtherHome home={elsewhere} to={`/recipes/${id}`} language={user.homeLanguage} />;
    notFound();
  }

  const ingredients = ingredientLines(recipe.ingredients);
  const instructions = instructionLines(recipe.instructions);
  const videoHref = safeExternalHref(recipe.videoUrl);
  const rating = ratingSummary(recipe.ratings);
  const own = recipe.homeId === user.homeId;
  const categoryIds = recipe.categories.map((filed) => filed.category.id);
  const lastHearts = recipe.ratings.find((given) => given.userId === user.id)?.hearts ?? null;

  return (
    // Leaving action mode comes back here with the multiplier it was cooking in the address.
    <TimesProvider servings={recipe.servings} initial={readTimes(asked)}>
      <div className="mb-6 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap gap-1.5">
            {recipe.categories.map((filed) => (
              <Badge key={filed.category.id}>{filed.category.name}</Badge>
            ))}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight break-words">{recipe.title}</h1>
          {recipe.totalTimeMinutes !== null && (
            <p className="mt-1 text-sm text-slate-500">
              {timeLabel(recipe.totalTimeMinutes, user.homeLanguage)}
            </p>
          )}
          {(!own || recipe.shares.length > 0) && (
            <p className="mt-1 text-sm text-slate-500">
              {own
                ? say(RECIPES.sharedWith, { homes: recipe.shares.map((share) => share.home.name).join(", ") })
                : say(RECIPES.sharedFrom, { home: recipe.home.name })}
            </p>
          )}
          {recipe.description && <p className="mt-1 text-sm text-slate-500">{recipe.description}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {/* The rating is about the recipe as a whole, so it sits by the title rather
              than with the ingredients; the hearts are in the sheet behind it. */}
          <RecipeRatingButton
            recipeId={recipe.id}
            average={rating?.average ?? null}
            count={rating?.count ?? 0}
            lastHearts={lastHearts}
            canReset={own && canAdministerCurrentHome(user)}
          />
          <RecipeMenu
            recipeId={recipe.id}
            label={recipe.title}
            className="-mr-2"
            {...(own
              ? {
                  editTitle: say(RECIPES.editRecipe),
                  editAction: updateRecipe,
                  editOverlay: recipeSaveOverlay(user.homeLanguage, {
                    ...recipe,
                    inFormat: isInFormat(recipe.cookSteps),
                  }),
                  deleteAction: deleteRecipe,
                  deleteMessage: [
                    say(RECIPES.deleteRecipeMessage, { title: recipe.title }),
                    ...(recipe.shares.length > 0 ? [say(RECIPES.bulkDeleteSharedToo)] : []),
                  ].join(" "),
                }
              : sharedRecipeMenu(user.homeLanguage, { title: recipe.title, from: recipe.home.name }))}
          >
            {own ? (
              <RecipeFields
                recipe={{ ...recipe, categoryIds }}
                categories={categories}
                language={user.homeLanguage}
              />
            ) : (
              <SharedRecipeFields
                from={recipe.home.name}
                categories={categories}
                selected={categoryIds}
                language={user.homeLanguage}
              />
            )}
          </RecipeMenu>
        </div>
      </div>

      <PhotoBanner photoId={recipe.photoId} alt={recipe.title} className="mb-6" placeholder="recipe" />

      {/* Start cooking, drawn only where there is something to cook — a recipe that is
          only a link has no steps to turn. Go to link, beside it rather than instead of
          it, for the source itself: a video-only recipe still needs a way to reach it now
          that it is no longer embedded on this page. */}
      {(instructions.length > 0 || videoHref || drawn) && (
        <div className="mb-6 flex flex-wrap gap-2">
          {instructions.length > 0 && (
            <CookLink recipeId={recipe.id}>{say(RECIPES.startCooking)}</CookLink>
          )}
          {videoHref && (
            <ButtonLink
              href={videoHref}
              target="_blank"
              rel="noopener noreferrer"
              variant="secondary"
              className="flex-1 sm:flex-none"
            >
              {say(RECIPES.goToLink)}
            </ButtonLink>
          )}
          {drawn && <RandomAgain recipeId={recipe.id} />}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Card>
          {/* The multiplier and "Add to list" are each an icon here, opening a sheet: both
              are done now and then, and as a stepper and a labelled button they crowded
              out the ingredients they belong to. */}
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="min-w-0 truncate text-sm font-semibold text-slate-500 uppercase">
              {say(RECIPES.ingredientsHeading)}
            </h2>
            <div className="flex shrink-0 items-center gap-1.5">
              {/* Only where there are amounts to scale. */}
              {ingredients.length > 0 && <TimesButton />}
              {/* Only where there is something to add. A recipe still being written would
                  otherwise offer to put nothing on a list. */}
              {ingredients.length > 0 && (
                <RecipeAddToList
                  action={addRecipeIngredients}
                  recipeId={recipe.id}
                  lists={lists.map((list) => ({
                    id: list.id,
                    title: list.title,
                    open: list._count.items,
                  }))}
                />
              )}
            </div>
          </div>
          {ingredients.length === 0 ? (
            <p className="text-sm text-slate-500">{say(RECIPES.noneListed)}</p>
          ) : (
            <ScaledIngredients lines={ingredients} />
          )}
        </Card>

        <Card>
          <h2 className="mb-3 text-sm font-semibold text-slate-500 uppercase">
            {say(RECIPES.instructionsHeading)}
          </h2>
          {instructions.length === 0 ? (
            <p className="text-sm text-slate-500">{say(RECIPES.noneWrittenFollowVideo)}</p>
          ) : (
            <ol className="space-y-2.5 text-sm">
              {instructions.map((step, index) => (
                <li key={index} className="flex gap-3">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-medium">
                    {index + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </TimesProvider>
  );
}
