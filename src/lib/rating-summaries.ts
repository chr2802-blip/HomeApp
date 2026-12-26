import { prisma } from "./prisma";
import { recipesOf } from "./recipe-sharing";

// Apart from `rating.ts`, which client components import: this one reaches the database.
/**
 * Every rated recipe's average and count in one home — those shared with it
 * included, and every home's ratings of them together — worked out by Postgres rather than
 * by fetching every rating ever given to every recipe on the page.
 *
 * `RecipeRating` has no `homeId`, so `homeDb` refuses it: the home is bound through the
 * rated recipe here (`recipesOf`), which is the one place it is asked this way. A recipe
 * missing from the map has no ratings — `ratingSummary`'s null.
 */
export async function ratingSummaries(homeId: string): Promise<Map<string, { average: number; count: number }>> {
  const rows = await prisma.recipeRating.groupBy({
    by: ["recipeId"],
    where: { recipe: recipesOf(homeId) },
    _avg: { hearts: true },
    _count: { _all: true },
  });
  return new Map(
    rows.map((row) => [row.recipeId, { average: row._avg.hearts ?? 0, count: row._count._all }]),
  );
}
