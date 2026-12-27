import { ACCOUNTS, expect, openHomeMenu, test } from "./helpers/fixtures";
import { CATEGORIES, HOME_NAME, prisma } from "./helpers/database";

/*
 * What a home has switched off is gone from the bar, the menu and the front page, its own
 * pages say so, and switching it on again brings all of it back.
 */
test("a module switched off in Settings is gone until it is switched on again", async ({ page, loginAs }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await loginAs(ACCOUNTS.admin);
  const bar = page.locator("nav.app-bottombar");
  await expect(bar.getByRole("link", { name: "Lists" })).toBeVisible();

  await page.goto("/settings/modules");
  const lists = page.getByRole("switch", { name: "Lists" });
  await expect(lists).toHaveAttribute("aria-checked", "true");
  await lists.click();
  await expect(lists).toHaveAttribute("aria-checked", "false");
  // The next tab in the person's order takes the place it left.
  await expect(bar.getByRole("link", { name: "Lists" })).toHaveCount(0);
  await expect(bar.getByRole("link", { name: "Tasks" })).toBeVisible();

  await page.goto("/lists");
  await expect(page.getByRole("heading", { name: "Lists is switched off" })).toBeVisible();
  await page.goto("/pantry");
  await expect(page.getByRole("heading", { name: "Supplies is switched off" })).toBeVisible();
  await openHomeMenu(page);
  await expect(page.getByRole("menuitem", { name: "Settings" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Supplies" })).toHaveCount(0);

  await page.goto("/settings/modules");
  await page.getByRole("switch", { name: "Lists" }).click();
  await expect(bar.getByRole("link", { name: "Lists" })).toBeVisible();
  await page.goto("/lists");
  await expect(page.getByRole("heading", { name: "Lists", level: 1 })).toBeVisible();
});

test("without the pantry, a home's only list is what the Lists tab opens", async ({ page, loginAs }) => {
  const db = prisma();
  const home = await db.home.findFirstOrThrow({ where: { name: HOME_NAME } });
  const admin = await db.user.findFirstOrThrow({ where: { email: ACCOUNTS.admin.email } });
  const groceries = await db.list.create({ data: { homeId: home.id, createdById: admin.id, title: "Groceries" } });

  await page.setViewportSize({ width: 390, height: 780 });
  await loginAs(ACCOUNTS.admin);
  await page.goto("/lists");
  await expect(page.getByRole("heading", { name: "Lists", level: 1 })).toBeVisible();

  await page.goto("/settings/modules");
  await page.getByRole("switch", { name: "Supplies" }).click();
  await expect(page.getByRole("switch", { name: "Supplies" })).toHaveAttribute("aria-checked", "false");
  await expect.poll(async () => (await db.home.findUniqueOrThrow({ where: { id: home.id } })).hiddenModules).toEqual(["pantry"]);

  // Pressing the switch while the page is still arriving scrolls it, and the tab bar goes out
  // with the scroll (`ScrollBars`): back at the top it always shows.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator("nav.app-bottombar").getByRole("link", { name: "Lists" }).click();
  await expect(page.getByRole("heading", { name: "Groceries", level: 1 })).toBeVisible();

  // Opened with nothing behind it, the arrow leads out rather than back into the list.
  await page.goto(`/lists/${groceries.id}`);
  await page.getByRole("link", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  // A second list is still made from the "+", and then there is an overview to show.
  await page.goto("/lists?new");
  await expect(page.getByRole("dialog", { name: "New list" })).toBeVisible();
  await db.list.create({ data: { homeId: home.id, createdById: admin.id, title: "Packing" } });
  await page.goto("/lists");
  await expect(page.getByRole("heading", { name: "Lists", level: 1 })).toBeVisible();
  await expect(page.locator("main nav")).toHaveCount(0);
});

test("a home with everything off still has its front page and the way to Settings", async ({ page, loginAs }) => {
  await prisma().home.updateMany({
    where: { name: HOME_NAME },
    data: { hiddenModules: ["food", "lists", "tasks", "baby", "wardrobe", "knitting"] },
  });
  await page.setViewportSize({ width: 390, height: 780 });
  await loginAs(ACCOUNTS.admin);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Today" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Create" })).toHaveCount(0);
  await expect(page.locator("nav.app-bottombar").getByRole("link")).toHaveCount(1);
});

test("the random recipe tile draws one, and another in its place", async ({ page, loginAs }) => {
  const db = prisma();
  const home = await db.home.findFirstOrThrow({ where: { name: HOME_NAME } });
  const member = await db.user.findFirstOrThrow({ where: { email: ACCOUNTS.member.email } });
  const category = await db.recipeCategory.findFirstOrThrow({ where: { homeId: home.id, name: CATEGORIES[0] } });
  for (const title of ["Soup", "Stew"]) {
    await db.recipe.create({
      data: {
        homeId: home.id,
        createdById: member.id,
        title,
        ingredients: "1 onion",
        instructions: "Boil it.",
        categories: { create: [{ categoryId: category.id }] },
      },
    });
  }
  await db.user.update({ where: { id: member.id }, data: { dashboardTiles: ["random", "plan", "cook"] } });

  await page.setViewportSize({ width: 390, height: 780 });
  await loginAs(ACCOUNTS.member);
  await expect(page.getByRole("link", { name: /Meal plan.*0\/7/ })).toBeVisible();
  await page.getByRole("link", { name: /Surprise/ }).click();
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toHaveText(/^(Soup|Stew)$/);
  const first = await title.textContent();
  await page.getByRole("link", { name: "Find another" }).click();
  await expect(title).toHaveText(first === "Soup" ? "Stew" : "Soup");

  // The one turned down is not a page behind this one.
  await page.goBack();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.getByRole("link", { name: /Get ideas/ }).click();
  await expect(page.getByRole("dialog", { name: "What can we cook?" })).toBeVisible();
  await expect(page).toHaveURL(/\/pantry$/);
});
