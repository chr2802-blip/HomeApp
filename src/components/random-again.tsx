"use client";

import Link from "next/link";
import { replacingNext } from "./back-button";
import { buttonClass } from "./ui";
import { useLanguage } from "./language-provider";
import { sayIn } from "@/lib/copy/say";
import { RECIPES } from "@/lib/copy/recipes";
import { RANDOM_NOT_PARAM, RANDOM_RECIPE_PATH } from "@/lib/recipes";

/**
 * Another draw, on a recipe come to by chance. It takes this one's place in the history,
 * so back leads to where the first was drawn rather than through every one turned down.
 */
export function RandomAgain({ recipeId }: { recipeId: string }) {
  const say = sayIn(useLanguage());
  return (
    <Link
      href={`${RANDOM_RECIPE_PATH}?${RANDOM_NOT_PARAM}=${recipeId}`}
      prefetch={false}
      replace
      onNavigate={replacingNext}
      className={buttonClass("secondary", "flex-1 sm:flex-none")}
    >
      <span aria-hidden="true" className="mr-1.5">🎲</span>
      {say(RECIPES.randomAgain)}
    </Link>
  );
}
