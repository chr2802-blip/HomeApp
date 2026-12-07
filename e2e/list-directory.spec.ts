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

test.describe("the dashboard's lists", () => {
  test.beforeEach(async ({ loginAs }) => {
    await loginAs(ACCOUNTS.member);
  });

  test("the dashboard shows the most used lists", async ({ page }) => {
    await seedLists(["Shopping", "Jobs"]);
    await page.goto("/dashboard");

    await expect(page.getByRole("heading", { name: "Most used lists" })).toBeVisible();
  });

  test("puts the list used most first, whatever its age", async ({ page }) => {
    // "Old" is the oldest and has the most rows, but none touched this month; "Busy"
    // has fewer, all of them lately. Use wins over size and over age.
    const old = await seedListWithItems("Old", 0, 5);
    await prisma().listItem.updateMany({
      where: { listId: old.id },
      data: { updatedAt: new Date(Date.now() - 60 * 24 * 3600_000) },
    });
    await seedListWithItems("Busy", 1, 3);
    await seedLists(["Empty"]);

    await page.goto("/dashboard");
    const section = page.locator("section").filter({ hasText: "Most used lists" });
    await expect(section.locator("p.font-medium")).toHaveText([/Busy/, /Old/, /Empty/]);
  });

  test("shows four lists and offers the rest, rather than the whole shelf", async ({ page }) => {
    // Explicit timestamps rather than six creates in a row: with nothing used, which
    // four the dashboard keeps is decided by createdAt, and six inserts a millisecond
    // apart is a race to leave in a test about ordering.
    const home = await prisma().home.findFirstOrThrow({ where: { name: HOME_NAME } });
    const owner = await prisma().user.findFirstOrThrow({ where: { email: ACCOUNTS.member.email } });
    const titles = ["One", "Two", "Three", "Four", "Five", "Six"];
    for (const [index, title] of titles.entries()) {
      await prisma().list.create({
        data: {
          homeId: home.id,
          createdById: owner.id,
          title,
          createdAt: new Date(Date.UTC(2026, 0, 1 + index)),
        },
      });
    }

    await page.goto("/dashboard");

    const section = page.locator("section").filter({ hasText: "Most used lists" });
    await expect(section.locator("p.font-medium")).toHaveCount(4);

    // The newest four, and a way to the two this section is not showing.
    await expect(section.getByText("Six", { exact: true })).toBeVisible();
    await expect(section.getByText("One", { exact: true })).toHaveCount(0);

    await section.getByRole("link", { name: "See all" }).click();
    await expect(page).toHaveURL(/\/lists$/);
    await expect(page.locator("p.font-medium")).toHaveCount(6);
  });

  test("draws a list's progress into the card's own bottom edge", async ({ page }) => {
    const home = await prisma().home.findFirstOrThrow({ where: { name: HOME_NAME } });
    const owner = await prisma().user.findFirstOrThrow({ where: { email: ACCOUNTS.member.email } });
    await prisma().list.create({
      data: {
        homeId: home.id,
        createdById: owner.id,
        title: "Weekly shop",
        items: {
          create: [
            { text: "Milk", position: 1, done: true },
            { text: "Bread", position: 2 },
          ],
        },
      },
    });

    await page.goto("/lists");
    const card = page.locator("[data-progress]").first().locator("..");
    const bar = card.locator("[data-progress]");
    await expect(bar).toHaveAttribute("data-progress", "50");

    // The page arrives with an entrance animation, so two boxes read in two round trips
    // can be taken at two different points of it and disagree by a few pixels. Wait for
    // the finite animations to finish, then read both in one frame.
    await page.waitForFunction(() =>
      document
        .getAnimations()
        .every((a) => a.playState !== "running" || a.effect?.getComputedTiming().endTime === Infinity),
    );
    const [cardBox, barBox] = await bar.evaluate((element) =>
      [element.parentElement!, element].map((node) => {
        const { x, y, width, height } = node.getBoundingClientRect();
        return { x, y, width, height };
      }),
    );

    // Edge to edge and flush with the bottom, rather than a rounded bar floating in the
    // card's padding. Both are inside the card's 1px border, which is the whole of the
    // slack allowed here.
    expect(Math.abs(barBox.width - cardBox.width)).toBeLessThanOrEqual(2);
    expect(Math.abs(barBox.x - cardBox.x)).toBeLessThanOrEqual(2);
    expect(
      Math.abs(barBox.y + barBox.height - (cardBox.y + cardBox.height)),
    ).toBeLessThanOrEqual(2);
  });

  test("offers nothing more when there is nothing more to offer", async ({ page }) => {
    await seedLists(["One", "Two"]);
    await page.goto("/dashboard");

    // A link promising the rest of two lists that are both already here.
    await expect(page.getByRole("link", { name: "See all" })).toHaveCount(0);
  });
});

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
