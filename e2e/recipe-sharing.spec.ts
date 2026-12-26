import { ACCOUNTS, expect, openMenu, sheetsClosed, test } from "./helpers/fixtures";
import { CATEGORIES, HOME_NAME, OTHER_HOME_NAME, prisma } from "./helpers/database";

/*
 * One recipe in two homes: shared from the recipe list, changed where it lives, seen
 * changed where it was shared, and removed there again.
 */
test("a recipe shared from the list follows its edits, and can be removed again", async ({ page, loginAs }) => {
  const db = prisma();
  const home = await db.home.findFirstOrThrow({ where: { name: HOME_NAME } });
  const owner = await db.user.findFirstOrThrow({ where: { email: ACCOUNTS.member.email } });
  const category = await db.recipeCategory.findFirstOrThrow({ where: { homeId: home.id, name: CATEGORIES[0] } });
  const soup = await db.recipe.create({
    data: {
      homeId: home.id,
      createdById: owner.id,
      title: "Soup",
      ingredients: "1 onion",
      instructions: "Boil it.",
      categories: { create: [{ categoryId: category.id }] },
    },
  });

  await loginAs(ACCOUNTS.member);
  await page.goto("/recipes");
  const card = page.locator("main .grid a").filter({ hasText: "Soup" });
  await expect(page.getByRole("button", { name: "Actions for Soup" })).toHaveAttribute("data-ready", "true");
  await expect(page.locator("[data-shared]")).toHaveCount(0);
  const box = (await card.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 3);
  await page.mouse.down();
  await expect(page.getByText("1 chosen")).toBeVisible();
  await page.mouse.up();

  await page.getByRole("button", { name: "Share", exact: true }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByText(OTHER_HOME_NAME).click();
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Sharing saved")).toBeVisible();
  await expect(page.getByText("1 chosen")).toHaveCount(0);

  // The card says so, in the corner the dots are not in.
  await expect(page.getByRole("img", { name: `Shared with ${OTHER_HOME_NAME}` })).toBeVisible();

  // The sheet opens on what is stored, from the card's three dots as well.
  await sheetsClosed(page);
  await openMenu(page, { label: "Soup" });
  await page.getByRole("menuitem", { name: "Share" }).click();
  await expect(page.getByRole("checkbox", { name: OTHER_HOME_NAME })).toBeChecked();

  await db.recipe.update({ where: { id: soup.id }, data: { title: "Onion soup" } });

  await loginAs(ACCOUNTS.outsider);
  await page.goto("/recipes");
  await expect(page.getByRole("heading", { name: /Shared with us/ })).toBeVisible();
  // A home with no categories of its own has nothing to narrow by them.
  await expect(page.getByRole("group", { name: "Filter by category" })).toHaveCount(0);
  await page.locator("main .grid a").filter({ hasText: "Onion soup" }).click();
  await expect(page.getByRole("heading", { name: "Onion soup", level: 1 })).toBeVisible();
  await expect(page.getByText(`From ${HOME_NAME}`)).toBeVisible();

  // Cooked from, but not corrected from.
  await page.getByRole("link", { name: "Start cooking" }).click();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByText("Boil it.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit step" })).toHaveCount(0);

  // Left by its own buttons: a page gone from mid-cook is brought straight back to it.
  await page.getByRole("button", { name: "Back", exact: true }).last().click();
  await page.getByRole("button", { name: "Close", exact: true }).last().click();
  await expect(page).toHaveURL(new RegExp(`/recipes/${soup.id}$`));
  await openMenu(page, { label: "Onion soup" });
  await expect(page.getByRole("menuitem", { name: "Edit" })).toHaveCount(0);
  await page.getByRole("menuitem", { name: "Remove" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await expect(page).toHaveURL(/\/recipes$/);
  await expect(page.getByText("Onion soup")).toHaveCount(0);
  expect(await db.recipe.count()).toBe(1);
});

/* A notification about a home that is not the one open asks before it moves anybody. */
test("a notification about another of your homes offers the way there", async ({ page, loginAs }) => {
  const db = prisma();
  const home = await db.home.findFirstOrThrow({ where: { name: HOME_NAME } });
  const other = await db.home.findFirstOrThrow({ where: { name: OTHER_HOME_NAME } });
  const member = await db.user.findFirstOrThrow({ where: { email: ACCOUNTS.member.email } });
  const cook = await db.user.findFirstOrThrow({ where: { email: ACCOUNTS.outsider.email } });
  await db.homeMember.create({ data: { userId: member.id, homeId: other.id, role: "USER" } });
  const stew = await db.recipe.create({
    data: { homeId: other.id, createdById: cook.id, title: "Stew", ingredients: "1 onion", instructions: "Boil it." },
  });

  await loginAs(ACCOUNTS.member);
  await page.goto(`/recipes/${stew.id}?home=${other.id}`);
  await expect(page.getByText(`This is in ${OTHER_HOME_NAME}`)).toBeVisible();
  expect((await db.user.findUniqueOrThrow({ where: { id: member.id } })).activeHomeId).toBe(home.id);
  await page.getByRole("button", { name: `Go to ${OTHER_HOME_NAME}` }).click();
  await expect(page.getByRole("heading", { name: "Stew", level: 1 })).toBeVisible();
});
