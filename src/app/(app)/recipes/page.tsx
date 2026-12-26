import { requireHomeUser } from "@/lib/auth";
import { homeDb } from "@/lib/home-db";
import { recipeReach, shareTargets } from "@/lib/recipe-sharing";
import { createRecipe } from "@/app/actions/recipes";
import { PageHeader } from "@/components/ui";
import { NewRecipeDialog } from "@/components/new-recipe-dialog";
import { RecipeDirectory, type RecipeSummary } from "@/components/recipe-directory";
import { OtherHome } from "@/components/other-home";
import { HOME_PARAM, otherHome } from "@/lib/other-home";
import { sayIn } from "@/lib/copy/say";
import { RECIPES } from "@/lib/copy/recipes";
import { isInFormat } from "@/lib/cook";
import { ratingSummaries } from "@/lib/rating-summaries";
import { canAdministerCurrentHome } from "@/lib/access";

/**
 * An import runs as a server action from this page, and it is the one thing in this app
 * that does two slow things in a row: a fetch of somebody else's site, and then the read
 * that turns what came back into a recipe. The platform's default ceiling is shorter than
 * the two of them together, and a function killed mid-read looks to the cook exactly like
 * an app that hung. The limits either half is allowed (`FETCH_TIMEOUT_MS` and
 * `NORMALIZE_TIMEOUT_MS`) add up to well under this, so this is a backstop rather than a
 * budget. It belongs on the segment rather than in `vercel.json`, which is schema-validated
 * and rejects keys it does not know.
 */
export const maxDuration = 60;

export default async function RecipesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireHomeUser();
  const elsewhere = otherHome(user, (await searchParams)[HOME_PARAM]);
  if (elsewhere) return <OtherHome home={elsewhere} to="/recipes" language={user.homeLanguage} />;
  const say = sayIn(user.homeLanguage);
  const db = homeDb(user.homeId);

  const [recipes, ratings, categories, lists, homes] = await Promise.all([
    // Only what a card draws, searches on or hands to its edit sheet. The headings each
    // recipe is filed under come back with it, as ids rather than rows: the page already
    // has every category's name, and the cards only need to know which of them a recipe
    // belongs to.
    recipeReach(user.homeId).findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        homeId: true,
        home: { select: { name: true } },
        shares: { select: { homeId: true } },
        title: true,
        photoId: true,
        description: true,
        ingredients: true,
        instructions: true,
        videoUrl: true,
        totalTimeMinutes: true,
        cookSteps: true,
        servings: true,
        // This home's headings: a shared recipe carries every home's.
        categories: { where: { category: { homeId: user.homeId } }, select: { categoryId: true } },
        // This person's newest rating only — what the card's rating sheet shows filled.
        ratings: {
          where: { userId: user.id },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { hearts: true },
        },
      },
    }),
    // Each card's average, added up by Postgres rather than every rating row fetched.
    ratingSummaries(user.homeId),
    // Alphabetical: the headings are a table of contents, and a household's own order
    // of creation is not one a reader can scan by. Only the two columns the page shows,
    // since these cross to the client.
    db.recipeCategory.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    // The lists that track amounts, for putting chosen recipes on one — the same choice
    // a recipe's own "Add to list" offers, in the same order.
    db.list.findMany({
      where: { trackAmounts: true },
      orderBy: { title: "asc" },
      select: { id: true, title: true, _count: { select: { items: { where: { done: false } } } } },
    }),
    shareTargets(user, user.homeId),
  ]);

  const summaries: RecipeSummary[] = recipes.map((recipe) => ({
    id: recipe.id,
    title: recipe.title,
    from: recipe.homeId === user.homeId ? null : recipe.home.name,
    // Who else has it is the business of the home it lives in, not of those it is shared with.
    sharedWith: recipe.homeId === user.homeId ? recipe.shares.map((share) => share.homeId) : [],
    categoryIds: recipe.categories.map((filed) => filed.categoryId),
    photoId: recipe.photoId,
    description: recipe.description,
    ingredients: recipe.ingredients,
    instructions: recipe.instructions,
    videoUrl: recipe.videoUrl,
    rating: ratings.get(recipe.id) ?? null,
    lastHearts: recipe.ratings[0]?.hearts ?? null,
    servings: recipe.servings,
    totalTimeMinutes: recipe.totalTimeMinutes,
    inFormat: isInFormat(recipe.cookSteps),
  }));

  return (
    <>
      <PageHeader
        title={say(RECIPES.title)}
        description={say(RECIPES.description)}
        action={<NewRecipeDialog categories={categories} action={createRecipe} />}
      />

      <RecipeDirectory
        recipes={summaries}
        categories={categories}
        homes={homes}
        lists={lists.map((list) => ({ id: list.id, title: list.title, open: list._count.items }))}
        canReset={canAdministerCurrentHome(user)}
      />
    </>
  );
}
