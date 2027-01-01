"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireHomeUser } from "@/lib/auth";
import { homeDb } from "@/lib/home-db";
import { tellHomesOfShares } from "@/lib/recipe-share-push";
import { takeAttempt } from "@/lib/rate-limit";
import { endShares } from "@/lib/recipe-sharing";
import { readCategoryChoice, RECIPE_IDS_FIELD, SHARE_HOMES_FIELD, SHARED_BEFORE_FIELD } from "@/lib/recipes";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { sayIn } from "@/lib/copy/say";
import { RECIPES } from "@/lib/copy/recipes";

const readIds = (formData: FormData, field: string) => [
  ...new Set(formData.getAll(field).map(String).filter(Boolean)),
];

function refreshRecipeViews(ids: string[]) {
  revalidatePath("/recipes");
  revalidatePath("/meals");
  revalidatePath("/dashboard");
  for (const id of ids) revalidatePath(`/recipes/${id}`);
}

/**
 * Shares the chosen recipes with the homes ticked, and stops sharing them with a home that
 * was ticked when the sheet opened and no longer is.
 *
 * The home on screen shares what is its own: another home's recipe is not found, one
 * shared *with* this home included, so a recipe is only ever passed on by the home it
 * lives in. Any member may, as any member may edit it. The home may be any on the
 * installation — nobody there is asked, and they can remove it again.
 */
export async function shareRecipes(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);

  const recipeIds = readIds(formData, RECIPE_IDS_FIELD);
  if (recipeIds.length === 0) return fail(say(RECIPES.bulkChooseRecipes));
  const own = await homeDb(user.homeId).recipe.count({ where: { id: { in: recipeIds } } });
  if (own !== recipeIds.length) return fail(say(RECIPES.bulkRecipesGone));

  const ticked = readIds(formData, SHARE_HOMES_FIELD);
  const dropped = readIds(formData, SHARED_BEFORE_FIELD).filter((id) => !ticked.includes(id));
  if (ticked.length === 0 && dropped.length === 0) return fail(say(RECIPES.shareChooseHome));

  const known = await prisma.home.count({ where: { id: { in: ticked, not: user.homeId } } });
  if (known !== ticked.length) return fail(say(RECIPES.shareHomeGone));

  // Read before the write, so a home hears only about what is new to it.
  // eslint-disable-next-line no-restricted-syntax -- the other homes' rows, for this home's own recipes
  const already = await prisma.recipeShare.findMany({
    where: { recipeId: { in: recipeIds }, homeId: { in: ticked } },
    select: { recipeId: true, homeId: true },
  });
  const had = new Set(already.map((row) => `${row.recipeId}|${row.homeId}`));

  // eslint-disable-next-line no-restricted-syntax -- written into the homes shared with; the recipes were checked as this home's own above
  await prisma.recipeShare.createMany({
    data: recipeIds.flatMap((recipeId) => ticked.map((homeId) => ({ recipeId, homeId }))),
    skipDuplicates: true,
  });
  for (const homeId of dropped) await endShares(recipeIds, homeId);

  const fresh = ticked
    .map((homeId) => ({ homeId, recipeIds: recipeIds.filter((id) => !had.has(`${id}|${homeId}`)) }))
    .filter((home) => home.recipeIds.length > 0);
  // Shared either way; how often one home is told of it is limited (`recipe-share`).
  const told: typeof fresh = [];
  for (const home of fresh) {
    if ((await takeAttempt("recipe-share", `${user.id}:${home.homeId}`)).allowed) told.push(home);
  }
  if (told.length > 0) {
    // After the answer, so whoever shares never waits for somebody else's phone.
    after(() => tellHomesOfShares({ fromHomeId: user.homeId, byUserId: user.id, shares: told }));
  }

  refreshRecipeViews(recipeIds);
  return ok(say(RECIPES.shareSaved));
}

/**
 * Takes a recipe another home shared out of this one ("Remove"). The recipe itself is
 * untouched where it lives. Anybody in the home may, as they may delete one of its own.
 */
export async function removeSharedRecipe(formData: FormData) {
  const user = await requireHomeUser();
  const recipeId = String(formData.get("recipeId"));
  await endShares([recipeId], user.homeId);
  refreshRecipeViews([recipeId]);
  redirect("/recipes");
}

/**
 * Files a shared recipe under this home's own headings — all this home may change about
 * it. None ticked is allowed, unlike on a recipe of its own: it still stands under "Shared
 * with us", so it cannot go missing from the page.
 */
export async function fileSharedRecipe(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const db = homeDb(user.homeId);
  const recipeId = String(formData.get("recipeId"));

  const share = await db.recipeShare.findFirst({ where: { recipeId }, select: { recipeId: true } });
  if (!share) return fail(say(RECIPES.bulkRecipesGone));

  const categoryIds = readCategoryChoice(formData);
  const known = await db.recipeCategory.count({ where: { id: { in: categoryIds } } });
  if (known !== categoryIds.length) return fail(say(RECIPES.categoryNoLongerExists));

  await prisma.$transaction([
    prisma.recipeCategoryLink.deleteMany({ where: { recipeId, category: { homeId: user.homeId } } }),
    prisma.recipeCategoryLink.createMany({ data: categoryIds.map((categoryId) => ({ recipeId, categoryId })) }),
  ]);

  refreshRecipeViews([recipeId]);
  return ok();
}
