import { ACCOUNTS, expect, test } from "./helpers/fixtures";
import { HOME_NAME, prisma } from "./helpers/database";
import type { Page } from "@playwright/test";

/** Puts a known set of lists in the home, newest last in the order given. */
async function seedLists(titles: string[]) {
  const home = await prisma().home.findFirstOrThrow({ where: { name: HOME_NAME } });
  const owner = await prisma().user.findFirstOrThrow({ where: { email: ACCOUNTS.member.email } });

  for (const title of titles) {
    await prisma().list.create({ data: { homeId: home.id, createdById: owner.id, title } });
  }
}

/** A list with `total` items, the first `done` of them already ticked off. */
async function seedListWithItems(title: string, done: number, total: number) {
  const home = await prisma().home.findFirstOrThrow({ where: { name: HOME_NAME } });
  const owner = await prisma().user.findFirstOrThrow({ where: { email: ACCOUNTS.member.email } });
  const list = await prisma().list.create({ data: { homeId: home.id, createdById: owner.id, title } });

  for (let index = 0; index < total; index++) {
    await prisma().listItem.create({
      data: { listId: list.id, text: `Item ${index}`, done: index < done },
    });
  }

  return list;
}

/** The list names currently shown on the lists page, top to bottom. */
const shownLists = (page: Page) => page.locator("p.font-medium").allInnerTexts();

test.describe("searching the lists", () => {
  test.beforeEach(async ({ loginAs, page }) => {
    await loginAs(ACCOUNTS.member);
    await seedLists(["Weekly shop", "Hardware store", "Jobs around the house", "Christmas"]);
    await page.goto("/lists");
  });

  /** Types into the box, retrying until React has hydrated enough to filter on it. */
  async function search(page: Page, text: string, expected: string[]) {
    await expect(async () => {
      await page.getByLabel("Search lists").fill(text);
      await expect.poll(() => shownLists(page), { timeout: 1000 }).toEqual(expected);
    }).toPass({ timeout: 20_000 });
  }

  test("narrows the lists to what matches", async ({ page }) => {
    expect(await shownLists(page)).toHaveLength(4);

    await search(page, "sho", ["Weekly shop"]);
  });

  test("matches anywhere in the name, whatever the case", async ({ page }) => {
    await search(page, "HOUSE", ["Jobs around the house"]);
  });

  test("says so when nothing matches", async ({ page }) => {
    await search(page, "nonsense", []);

    await expect(page.getByText("No list matches “nonsense”.")).toBeVisible();
  });

  test("clearing the box brings them all back", async ({ page }) => {
    await search(page, "sho", ["Weekly shop"]);
    await search(page, "", ["Christmas", "Jobs around the house", "Hardware store", "Weekly shop"]);
  });
});

test.describe("lists with everything ticked off", () => {
  test.beforeEach(async ({ loginAs }) => {
    await loginAs(ACCOUNTS.member);
  });

  test("folds a finished list under Done, leaving lists with things left showing", async ({
    page,
  }) => {
    await seedListWithItems("Weekly shop", 0, 2);
    await seedListWithItems("Errands", 1, 1);
    await page.goto("/lists");

    // Errands is newer and would otherwise sort first, but every item on it is done.
    expect(await shownLists(page)).toEqual(["Weekly shop"]);

    const section = page.getByRole("button", { name: "Done (1)" });
    await expect(section).toBeVisible();
    await expect(section).toHaveAttribute("aria-expanded", "false");

    await section.click();
    expect(await shownLists(page)).toEqual(["Weekly shop", "Errands"]);
  });

  test("an empty list is not treated as done", async ({ page }) => {
    await seedLists(["Shopping"]);
    await page.goto("/lists");

    expect(await shownLists(page)).toEqual(["Shopping"]);
    await expect(page.getByRole("button", { name: /Done/ })).toHaveCount(0);
  });
});
