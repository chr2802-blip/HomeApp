import type { HomeLanguage } from "@prisma/client";
import { fileSharedRecipe, removeSharedRecipe } from "@/app/actions/recipe-sharing";
import { CategoryField, type CategoryOption } from "@/components/recipe-fields";
import { sayIn } from "@/lib/copy/say";
import { RECIPES } from "@/lib/copy/recipes";

/**
 * What the three dots offer on a recipe another home has shared, in place of Edit and
 * Delete: this home's own headings, and Remove. One object for the card and the recipe's
 * page, so the two cannot come to offer different things.
 */
export function sharedRecipeMenu(language: HomeLanguage, recipe: { title: string; from: string }) {
  const say = sayIn(language);
  return {
    editLabel: say(RECIPES.categories),
    editTitle: say(RECIPES.categories),
    editAction: fileSharedRecipe,
    deleteLabel: say(RECIPES.sharedRemove),
    deleteConfirmLabel: say(RECIPES.sharedRemove),
    deleteMessage: say(RECIPES.sharedRemoveMessage, { title: recipe.title, home: recipe.from }),
    deleteAction: removeSharedRecipe,
  };
}

/** The sheet behind "Categories": the headings, and where the recipe itself is edited. */
export function SharedRecipeFields({
  from,
  categories,
  selected,
  language,
}: {
  from: string;
  categories: CategoryOption[];
  selected: string[];
  language: HomeLanguage;
}) {
  return (
    <>
      <p className="text-sm text-slate-600">{sayIn(language)(RECIPES.sharedEditedBy, { home: from })}</p>
      <CategoryField categories={categories} selected={selected} language={language} />
    </>
  );
}
