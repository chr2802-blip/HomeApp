import type { Prisma } from "@prisma/client";
import { canAccessHome } from "./access";
import type { SessionUser } from "./auth";
import { NotAllowedError } from "./not-allowed";
import { prisma } from "./prisma";

/*
 * A recipe lives in one home and may be shown in others (`RecipeShare`). `homeDb` answers
 * "what does this home own", which is the right question for editing and deleting; what a
 * home *has to cook from* is asked here. This is the one file that crosses homes to answer.
 */

/** The recipes a home has: its own, and those shared with it. */
export const recipesOf = (homeId: string) =>
  ({ OR: [{ homeId }, { shares: { some: { homeId } } }] }) satisfies Prisma.RecipeWhereInput;

const READS = new Set(["findUnique", "findUniqueOrThrow", "findFirst", "findFirstOrThrow", "findMany", "count"]);

/**
 * `homeDb(homeId).recipe` for reading, with the recipes shared with the home included.
 *
 * Reads only: a shared recipe is written by its own home and nobody else, so a write is
 * refused here rather than scoped, and goes through `homeDb` as before. The clause is added
 * under `AND`, so it cannot replace an `OR` the caller brought along.
 */
export function recipeReach(homeId: string) {
  return prisma.$extends({
    name: "recipe-reach",
    query: {
      recipe: {
        async $allOperations({ operation, args, query }) {
          if (!READS.has(operation)) {
            throw new Error(`recipeReach only reads; write a home's own recipes through homeDb ("${operation}").`);
          }
          const { where = {}, ...rest } = args as { where?: Prisma.RecipeWhereInput };
          const and = where.AND === undefined ? [] : [where.AND].flat();
          return query({ ...rest, where: { ...where, AND: [...and, recipesOf(homeId)] } } as typeof args);
        },
      },
    },
  }).recipe;
}

/**
 * One recipe somebody may read and rate: it belongs to, or is shared with, any home they
 * are in. Changing it asks more than this — `homeScoped`, of the recipe's own home.
 */
export async function readableRecipe(user: SessionUser, id: string) {
  const recipe = await prisma.recipe.findUnique({
    where: { id },
    include: { shares: { select: { homeId: true } } },
  });
  if (!recipe) throw new Error("Recipe not found");
  const homes = [recipe.homeId, ...recipe.shares.map((share) => share.homeId)];
  if (!homes.some((homeId) => canAccessHome(user, homeId))) throw new NotAllowedError();
  return recipe;
}

/** A home a recipe can be shared with, as the sheet draws it. */
export type ShareTarget = Prisma.HomeGetPayload<{ select: { id: true; name: true; theme: true } }>;

/**
 * Every other home on the installation, the person's own first. All of them and not only
 * theirs, by the household's choice: sharing is with the neighbours too. Only what a home
 * is called and its colour leaves here.
 */
export async function shareTargets(user: SessionUser, homeId: string): Promise<ShareTarget[]> {
  const homes = await prisma.home.findMany({
    where: { id: { not: homeId } },
    orderBy: { name: "asc" },
    select: { id: true, name: true, theme: true },
  });
  const mine = (home: ShareTarget) => user.homes.some((own) => own.id === home.id);
  return [...homes.filter(mine), ...homes.filter((home) => !mine(home))];
}

/**
 * Takes recipes out of a home they were shared with, whichever side asked.
 *
 * What the home had hung on them goes too — its headings, the days it planned to cook
 * them, the note on its lists saying which recipe asked — exactly as deleting a recipe
 * takes them, because to this home it is gone. The ratings stay: they are the recipe's.
 *
 * Only recipes actually shared with the home are touched, so an id of the home's *own*
 * recipe can never lose its headings here.
 */
export async function endShares(recipeIds: string[], homeId: string): Promise<number> {
  return prisma.$transaction(async (tx) => {
    const shares = await tx.recipeShare.findMany({
      where: { homeId, recipeId: { in: recipeIds } },
      select: { recipeId: true },
    });
    const recipeId = { in: shares.map((share) => share.recipeId) };
    await tx.recipeCategoryLink.deleteMany({ where: { recipeId, category: { homeId } } });
    await tx.mealPlan.deleteMany({ where: { recipeId, homeId } });
    await tx.listItemSource.deleteMany({ where: { recipeId, item: { list: { homeId } } } });
    return (await tx.recipeShare.deleteMany({ where: { recipeId, homeId } })).count;
  });
}
