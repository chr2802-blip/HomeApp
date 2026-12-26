import { redirect } from "next/navigation";
import { requireHomeUser } from "@/lib/auth";
import { randomRecipeId } from "@/lib/recipe-suggestion";
import { RANDOM_NOT_PARAM, RANDOM_PARAM } from "@/lib/recipes";

/**
 * Draws a recipe and goes to it — the dashboard's "Random recipe" tile, and "Find another"
 * on the recipe it landed on, which names that one (`not`) so the draw is a different one.
 */
export default async function RandomRecipePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireHomeUser();
  const not = (await searchParams)[RANDOM_NOT_PARAM];
  const id = await randomRecipeId(user.homeId, typeof not === "string" ? not : undefined);
  redirect(id ? `/recipes/${id}?${RANDOM_PARAM}=1` : "/recipes");
}
