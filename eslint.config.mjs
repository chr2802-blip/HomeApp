import { readFileSync } from "fs";
import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

/**
 * The models that carry a home, read from the schema the way `src/lib/home-db.ts` reads
 * them from Prisma — a model has a `homeId` column or it does not. The list this replaced
 * was typed by hand and stopped at the seven models that existed when it was written, so
 * `prisma.pantryItem` or `prisma.mealPlan` in a page passed lint.
 */
const HOME_SCOPED_MODELS = [
  ...readFileSync(new URL("./prisma/schema.prisma", import.meta.url), "utf8").matchAll(
    /^model (\w+) \{([^}]*)\}/gm,
  ),
]
  .filter(([, , body]) => /^\s+homeId\s/m.test(body))
  .map(([, name]) => name[0].toLowerCase() + name.slice(1));

/** Pages and components read home-scoped models through `homeDb` — see the block below. */
const TENANCY = [
    {
      selector:
        `MemberExpression[object.name='prisma'][property.name=/^(${HOME_SCOPED_MODELS.join("|")})$/]`,
      message:
        "Read home-scoped models through homeDb(homeId) so the home cannot be left out. Use prisma directly only where crossing homes is the point.",
    },
    {
      /*
       * User is not home-scoped: somebody belongs to several homes, so there is no
       * homeId on the row for homeDb to carry. A page that asks prisma.user for a
       * home's people is asking for every account on the installation.
       */
      selector: "MemberExpression[object.name='prisma'][property.name='user']",
      message:
        "A user belongs to several homes, so there is no such thing as this home's users. Read the roster as homeDb(homeId).homeMember and the person as an include on it.",
    },
    {
      /*
       * ListItem and ListFavorite carry no homeId, so homeDb would pass a query
       * straight through unscoped — the opposite of the rule above. Both are
       * reached through their list: include them on a list query already made
       * through homeDb. `homeDb` refuses them outright for the same reason, so
       * the advice above would not even have worked.
       */
      selector:
        "MemberExpression[object.name='prisma'][property.name=/^(listItem|listItemSource|listFavorite|listCategory)$/]",
      message:
        "Read a list's items, the recipes that put them there, its favourites and its own categories as an include on a homeDb list query. Reaching them directly here would not be scoped to a home at all.",
    },
    {
      /*
       * RecipeCategoryLink and RecipeRating carry no homeId either, for the same
       * reason and with the same consequence: both are reached through their recipe.
       */
      selector: "MemberExpression[object.name='prisma'][property.name=/^(recipeCategoryLink|recipeRating)$/]",
      message:
        "Read a recipe's categories and ratings as an include on a homeDb recipe query. prisma.recipeCategoryLink or prisma.recipeRating here would not be scoped to a home at all.",
    },
    {
      /*
       * A wardrobe is a person's own and carries no homeId: homeDb refuses it, and
       * ownDb(userId) carries the owner into every query instead.
       */
      selector: "MemberExpression[object.name='prisma'][property.name=/^(wardrobeItem|knitProject|knitYarn|knitCost|knitCounter|knitCountLog|knitNeedle|knitPattern|knitPatternPart|knitPatternYarn|knitStashYarn|knitStepNote|knitAbbreviation)$/]",
      message:
        "Read somebody's wardrobe through ownDb(user.id), which carries the owner into every query. prisma.wardrobeItem here would show one person another's clothes.",
    },
];

/** Copy written into a screen rather than through `src/lib/copy/` — see the block below. */
const COPY = [
    {
      // Three letters rather than one, so `&nbsp;`, `·`, `%` and an emoji pass.
      selector: "JSXText[value=/[A-Za-z]{3}/]",
      message:
        "Say this through a phrase in src/lib/copy/ — a line written here is English for every household, including the Danish ones.",
    },
    {
      selector:
        "JSXAttribute[name.name=/^(title|label|description|placeholder|message|summaryLabel|submitLabel|pendingLabel|successLabel|hint|aria-label)$/] > Literal[value=/[A-Za-z]{3}/]",
      message:
        "Say this through a phrase in src/lib/copy/. A label passed as a literal is copy wherever it is going.",
    },
];
const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
      "playwright-report/**",
      "test-results/**",
    ],
  },
  {
    // Playwright fixtures take a callback named `use`, which the React Hooks rule
    // mistakes for a hook call. There is no React in these files.
    files: ["e2e/**/*.ts"],
    rules: { "react-hooks/rules-of-hooks": "off" },
  },
  {
    /*
     * Pages are where a new feature gets written, and where a forgotten
     * `where: { homeId }` would quietly show one household another's data. They read
     * home-scoped models through `homeDb`, which carries the home for them.
     *
     * Lib code is left out: it is written by someone already thinking about scoping, and
     * the reminder job has to read across homes on purpose. Actions have a block of their
     * own below.
     */
    files: ["src/app/**/page.tsx", "src/app/**/layout.tsx", "src/components/**/*.tsx"],
    rules: {
      "no-restricted-syntax": ["error", ...TENANCY],
    },
  },
  {
    /*
     * Actions too, but only the home-scoped models: an action reaches a list's items, a
     * recipe's ratings or a user through rows it has already checked, which the rest of
     * TENANCY would refuse. Where crossing homes is the point — the `…InScope` finders,
     * which look a record up across every home the caller belongs to before asserting
     * access, and batch transactions, which take only the base client's queries — the
     * line carries an `eslint-disable-next-line` saying so.
     */
    files: ["src/app/actions/**/*.ts"],
    rules: {
      "no-restricted-syntax": ["error", TENANCY[0]],
    },
  },
  {
    /*
     * A string written into a screen is a string one of these households cannot read.
     *
     * Nothing derived can catch this: a line in JSX that never reached
     * `src/lib/copy/` is not in any structure a test could walk, and it renders
     * perfectly in English for however long it takes somebody Danish to open that
     * screen. So it is caught where `prisma.list` is caught — by the shape of the
     * syntax, at the moment it is typed.
     *
     * `files` is the frontier, not a style choice: it names exactly the screens and
     * components already converted, and widening it is how the rest of the app gets
     * done. When it reads `src/app/**` and `src/components/**` whole, there is
     * nothing left to convert, and the rule itself says so rather than somebody's
     * count.
     */
    files: [
      "src/app/(app)/layout.tsx",
      "src/app/(app)/pantry/page.tsx",
      "src/app/(app)/lists/page.tsx",
      "src/app/(app)/lists/[id]/page.tsx",
      "src/components/pantry-row.tsx",
      "src/components/add-to-list-menu.tsx",
      "src/components/new-recipe-dialog.tsx",
      "src/components/recipe-import-field.tsx",
      "src/components/home-menu.tsx",
      "src/components/bottom-nav.tsx",
      "src/components/nav-links.tsx",
      "src/components/language-field.tsx",
      "src/components/item-menu.tsx",
      "src/components/confirm-button.tsx",
      "src/components/confirm-dialog.tsx",
      "src/components/modal.tsx",
      "src/components/context-menu.tsx",
      "src/components/list-directory.tsx",
      "src/components/list-items.tsx",
      "src/components/add-item-form.tsx",
      "src/components/amounts-field.tsx",
      "src/components/favorite-button.tsx",
      "src/components/amount-picker.tsx",
      "src/components/queue-status.tsx",
      "src/app/(app)/tasks/page.tsx",
      "src/components/task-row.tsx",
      "src/components/logout-button.tsx",
      "src/components/task-done-button.tsx",
      "src/components/task-snooze.tsx",
      "src/components/repeat-field.tsx",
      "src/components/assignee-field.tsx",
      "src/app/(app)/recipes/page.tsx",
      "src/app/(app)/recipes/new/page.tsx",
      "src/app/(app)/recipes/[id]/page.tsx",
      "src/app/(app)/recipes/[id]/edit/page.tsx",
      "src/components/recipe-directory.tsx",
      "src/components/recipe-fields.tsx",
      "src/components/recipe-form.tsx",
      "src/components/cook-mode.tsx",
      "src/components/recipe-categories-admin.tsx",
      "src/app/(app)/recipes/[id]/cook/page.tsx",
      "src/app/(app)/meals/page.tsx",
      "src/components/meal-week.tsx",
      "src/components/meal-picker.tsx",
      "src/components/add-to-meal-plan-menu-item.tsx",
      "src/app/(app)/dashboard/page.tsx",
      "src/components/week-progress.tsx",
      "src/components/notification-setup.tsx",
      "src/components/suggested-recipe.tsx",
      "src/app/(app)/settings/page.tsx",
      "src/components/reminder-status.tsx",
      "src/components/storage-usage.tsx",
      "src/components/ai-spend.tsx",
      "src/components/invite-link-form.tsx",
      "src/components/share-link.tsx",
      "src/app/(app)/admin/system/page.tsx",
      "src/app/(app)/admin/page.tsx",
      "src/app/(app)/admin/homes/page.tsx",
      "src/app/(app)/homes/page.tsx",
      "src/app/login/page.tsx",
      "src/app/login/login-form.tsx",
      "src/app/join/[token]/page.tsx",
      "src/app/join/[token]/join-form.tsx",
      "src/app/(app)/profile/page.tsx",
    ],
    rules: {
      // TENANCY again, because flat config does not merge a rule's options across blocks:
      // a later block that sets `no-restricted-syntax` replaces the earlier one for every
      // file both match. Listing only COPY here switched the tenancy rule off on every
      // converted screen — which by 2026-10 was nearly all of them — without a word.
      "no-restricted-syntax": ["error", ...TENANCY, ...COPY],
    },
  },
];

export default eslintConfig;
