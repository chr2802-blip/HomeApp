import type { Locator } from "@playwright/test";
import { ACCOUNTS, clickAndConfirm, expect, openDialog, openMenu, sheetsClosed, test } from "./helpers/fixtures";
import { prisma } from "./helpers/database";

test.beforeEach(async ({ loginAs, page }) => {
  await loginAs(ACCOUNTS.member);
  await page.goto("/lists");
});

test("the empty state invites you to make a first list", async ({ page }) => {
  await expect(
    page.getByText("No lists yet. Start one for the next shop with the button above."),
  ).toBeVisible();
});

test("creating a list opens it", { tag: "@smoke" }, async ({ page }) => {
  await openDialog(page, "New list");
  await page.getByLabel("List name").fill("Weekly shop");
  await page.getByRole("button", { name: "Create list" }).click();

  await expect(page).toHaveURL(/\/lists\/[a-z0-9]+$/);
  await expect(page.getByRole("heading", { name: "Weekly shop" })).toBeVisible();
  await expect(page.getByText("This list is empty — add something below.")).toBeVisible();
});

test("ticking an item off folds it into the completed section", { tag: "@smoke" }, async ({ page }) => {
  await openDialog(page, "New list");
  await page.getByLabel("List name").fill("Groceries");
  await page.getByRole("button", { name: "Create list" }).click();
  await page.waitForURL(/\/lists\/[a-z0-9]+$/);

  for (const item of ["Milk", "Bread", "Eggs"]) {
    await page.getByPlaceholder("Add an item").fill(item);
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByText(item, { exact: true })).toBeVisible();
  }

  // Nothing is completed yet, so there is no section to fold away.
  await expect(page.getByRole("button", { name: /Completed/ })).toHaveCount(0);

  const milkRow = page.locator("div").filter({ hasText: /^Milk/ }).last();
  await milkRow.getByRole("button", { name: "Mark as done" }).click();

  // The ticked item leaves the open list and is hidden inside the new section.
  const section = page.getByRole("button", { name: "Completed (1)" });
  await expect(section).toBeVisible();
  await expect(section).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByText("Milk", { exact: true })).toBeHidden();
  await expect(page.getByText("Bread", { exact: true })).toBeVisible();
  await expect(page.getByText("Eggs", { exact: true })).toBeVisible();

  // Opening it shows the item again, still tickable.
  await section.click();
  await expect(section).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText("Milk", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Mark as not done" }).click();
  await expect(page.getByRole("button", { name: /Completed/ })).toHaveCount(0);
  await expect(page.getByText("Milk", { exact: true })).toBeVisible();
});

test("the completed section starts folded away on every visit", async ({ page }) => {
  await openDialog(page, "New list");
  await page.getByLabel("List name").fill("Groceries");
  await page.getByRole("button", { name: "Create list" }).click();
  await page.waitForURL(/\/lists\/[a-z0-9]+$/);

  await page.getByPlaceholder("Add an item").fill("Milk");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: "Mark as done" }).click();

  const section = page.getByRole("button", { name: "Completed (1)" });
  await section.click();
  await expect(page.getByText("Milk", { exact: true })).toBeVisible();

  await page.reload();

  await expect(page.getByRole("button", { name: "Completed (1)" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await expect(page.getByText("Milk", { exact: true })).toBeHidden();
});

test("there is no clear-completed button", async ({ page }) => {
  await openDialog(page, "New list");
  await page.getByLabel("List name").fill("Groceries");
  await page.getByRole("button", { name: "Create list" }).click();
  await page.waitForURL(/\/lists\/[a-z0-9]+$/);

  await page.getByPlaceholder("Add an item").fill("Milk");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: "Mark as done" }).click();
  await expect(page.getByRole("button", { name: "Completed (1)" })).toBeVisible();

  await expect(page.getByRole("button", { name: /Clear/ })).toHaveCount(0);
});

test("every tick comes off at once, and the rows stay where they were", async ({ page }) => {
  await openDialog(page, "New list");
  await page.getByLabel("List name").fill("Packing");
  await page.getByRole("button", { name: "Create list" }).click();
  await page.waitForURL(/\/lists\/[a-z0-9]+$/);

  for (const item of ["Sleeping bags", "Torch", "Board games"]) {
    await page.getByPlaceholder("Add an item").fill(item);
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByText(item, { exact: true })).toBeVisible();
  }
  for (const item of ["Sleeping bags", "Board games"]) {
    const row = page.locator("div").filter({ hasText: new RegExp(`^${item}`) }).last();
    await row.getByRole("button", { name: "Mark as done" }).click();
  }
  await expect(page.getByRole("button", { name: "Completed (2)" })).toBeVisible();

  // Offered on the folded heading, and asked about before anything happens.
  await page.getByRole("button", { name: "Untick all", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Untick everything?" });
  await expect(sheet).toContainText("All 2 ticked items go back on the list");
  await sheet.getByRole("button", { name: "Untick all" }).click();

  await expect(page.getByRole("button", { name: /Completed/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Mark as done" })).toHaveCount(3);

  // Kept, and in the order the list was written in rather than the order it came back.
  await sheetsClosed(page);
  await page.reload();
  await expect(page.getByRole("button", { name: "Mark as done" })).toHaveCount(3);
  await expect(page.getByRole("button", { name: /Completed/ })).toHaveCount(0);
  const texts = await page.getByRole("button", { name: /^Edit / }).allTextContents();
  expect(texts.map((text) => text.trim())).toEqual(["Sleeping bags", "Torch", "Board games"]);
});

/**
 * What a bar is actually drawing, as the browser lays it out: the fraction of the track
 * its fill covers, and the colour that fill is painted in.
 *
 * Both can fail silently and separately. A fill whose `--chart-lists` resolved to
 * nothing is transparent — a bar reading 0% on a list that is nearly done — and a width
 * that never arrived is a bar telling the same lie with the colour intact. The number
 * in `data-progress` is what the bar says; this is what it shows.
 */
async function drawn(bar: Locator) {
  return bar.evaluate((track) => {
    const fill = track.firstElementChild as HTMLElement;
    return {
      ratio: fill.getBoundingClientRect().width / track.getBoundingClientRect().width,
      colour: getComputedStyle(fill).backgroundColor,
    };
  });
}

test("the list says how far along it is, and the bar draws what it says", async ({ page }) => {
  await openDialog(page, "New list");
  await page.getByLabel("List name").fill("Weekend jobs");
  await page.getByRole("button", { name: "Create list" }).click();
  await page.waitForURL(/\/lists\/[a-z0-9]+$/);

  for (const item of ["Bins", "Washing"]) {
    await page.getByPlaceholder("Add an item").fill(item);
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByText(item, { exact: true })).toBeVisible();
  }

  await expect(page.getByText("2 missing")).toBeVisible();

  await page.getByRole("button", { name: "Mark as done" }).first().click();

  // The count is told by the same optimistic state the rows are, so it moves on the
  // press rather than on the answer — which is also why the row it belongs to is still
  // sliding away while this is already true.
  await expect(page.getByText("1 missing")).toBeVisible();

  const bar = page.locator("[data-progress]").first();
  await expect(bar).toHaveAttribute("data-progress", "50");
  await expect
    .poll(async () => Math.round((await drawn(bar)).ratio * 100))
    .toBe(50);
  expect((await drawn(bar)).colour).not.toBe("rgba(0, 0, 0, 0)");

  // Coming back to it, the bar fills up from empty to where the list is rather than
  // arriving there — and it still lands on what it says. The name is asked rather than
  // a running animation, which may already be over by the time anybody looks.
  await expect.poll(() => prisma().listItem.count({ where: { done: true } })).toBe(1);
  await page.reload();
  await expect(bar).toHaveAttribute("data-progress", "50");
  expect(
    await bar.evaluate((track) => getComputedStyle(track.firstElementChild!).animationName),
  ).toBe("progress-fill");
  await expect
    .poll(async () => Math.round((await drawn(bar)).ratio * 100))
    .toBe(50);

  // And the card on the lists page says the same about the stored rows — without
  // filling in, which only the list's own page does.
  await page.goto("/lists");
  const card = page.locator("[data-progress]").first();
  await expect(card).toHaveAttribute("data-progress", "50");
  expect(
    await card.evaluate((track) => getComputedStyle(track.firstElementChild!).animationName),
  ).toBe("none");
});

test("the last tick clears the list and says so", { tag: "@smoke" }, async ({ page }) => {
  await openDialog(page, "New list");
  await page.getByLabel("List name").fill("One job");
  await page.getByRole("button", { name: "Create list" }).click();
  await page.waitForURL(/\/lists\/[a-z0-9]+$/);

  await page.getByPlaceholder("Add an item").fill("Bins");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Bins", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Mark as done" }).click();

  await expect(page.getByText("All done 🎉")).toBeVisible();
  await expect(page.locator("[data-progress]").first()).toHaveAttribute("data-progress", "100");
  await expect(page.getByText("Nice — everything here is ticked off.")).toBeVisible();
});

test("a ticked row says who picked it up, and the dashboard counts the week", async ({
  page,
}) => {
  await openDialog(page, "New list");
  await page.getByLabel("List name").fill("Corner shop");
  await page.getByRole("button", { name: "Create list" }).click();
  await page.waitForURL(/\/lists\/[a-z0-9]+$/);

  await page.getByPlaceholder("Add an item").fill("Milk");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Milk", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Mark as done" }).click();
  await expect.poll(() => prisma().listItem.count({ where: { done: true } })).toBe(1);

  // The name is inside the folded-away section, so open it to read the row.
  await page.getByRole("button", { name: "Completed (1)" }).click();
  await expect(page.getByText(`Ticked off by ${ACCOUNTS.member.name}`)).toBeVisible();

  // That tick left nothing open, which is the household's week — the only place a
  // clearing is ever recorded, and the only thing the streak is counted from.
  await page.goto("/dashboard");
  await expect(page.getByText("🔥 A list cleared · 1 list cleared this week")).toBeVisible();
});

test("an item can be removed outright", { tag: "@smoke" }, async ({ page }) => {
  await openDialog(page, "New list");
  await page.getByLabel("List name").fill("Hardware");
  await page.getByRole("button", { name: "Create list" }).click();
  await page.waitForURL(/\/lists\/[a-z0-9]+$/);

  await page.getByPlaceholder("Add an item").fill("Screws");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Screws", { exact: true })).toBeVisible();

  await clickAndConfirm(page, "Remove");
  await expect(page.getByText("This list is empty — add something below.")).toBeVisible();
});

test("a list can be renamed", async ({ page }) => {
  await openDialog(page, "New list");
  await page.getByLabel("List name").fill("Old name");
  await page.getByRole("button", { name: "Create list" }).click();
  await page.waitForURL(/\/lists\/[a-z0-9]+$/);

  await openMenu(page);
  await openDialog(page, "Edit");
  await page.getByLabel("List name").fill("New name");
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(page.getByRole("heading", { name: "New name" })).toBeVisible();
});

test("deleting a list returns to the index and the list is gone", async ({ page }) => {
  await openDialog(page, "New list");
  await page.getByLabel("List name").fill("Doomed list");
  await page.getByRole("button", { name: "Create list" }).click();
  await page.waitForURL(/\/lists\/[a-z0-9]+$/);

  await openMenu(page);
  await clickAndConfirm(page, "Delete");

  await expect(page).toHaveURL(/\/lists$/);
  await expect(page.getByText("Doomed list")).toBeHidden();
});

test("the index shows open and total counts", async ({ page }) => {
  await openDialog(page, "New list");
  await page.getByLabel("List name").fill("Counted");
  await page.getByRole("button", { name: "Create list" }).click();
  await page.waitForURL(/\/lists\/[a-z0-9]+$/);

  for (const item of ["One", "Two"]) {
    await page.getByPlaceholder("Add an item").fill(item);
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByText(item, { exact: true })).toBeVisible();
  }
  await page.getByRole("button", { name: "Mark as done" }).first().click();
  // The ticked item is folded away, which is how we know the press was seen.
  await expect(page.getByRole("button", { name: "Completed (1)" })).toBeVisible();

  // But a tick is optimistic: the item folds away the instant it is pressed, before the
  // action has been answered. The page about to be opened counts the *stored* items, so
  // what has to be waited on is the row — the write lands after the optimistic change does.
  await expect.poll(() => prisma().listItem.count({ where: { done: true } })).toBe(1);

  await page.goto("/lists");
  await expect(page.getByText("1 open · 2 total")).toBeVisible();
});

test("duplicating a list copies its items, unticked, into a new list", async ({ page }) => {
  await openDialog(page, "New list");
  await page.getByLabel("List name").fill("Packing");
  await page.getByRole("button", { name: "Create list" }).click();
  await page.waitForURL(/\/lists\/[a-z0-9]+$/);
  const originalUrl = page.url();

  for (const item of ["Toothbrush", "Charger"]) {
    await page.getByPlaceholder("Add an item").fill(item);
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByText(item, { exact: true })).toBeVisible();
  }
  const row = page.locator("div").filter({ hasText: /^Toothbrush/ }).last();
  await row.getByRole("button", { name: "Mark as done" }).click();
  await expect(page.getByRole("button", { name: "Completed (1)" })).toBeVisible();

  await openMenu(page, { label: "Packing" });
  await page.getByRole("menuitem", { name: "Duplicate" }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByText("All 2 items come along, unticked")).toBeVisible();
  await expect(sheet.getByLabel("List name")).toHaveValue("Packing (copy)");
  await sheet.getByLabel("List name").fill("Packing, ski");
  await sheet.getByRole("button", { name: "Make the copy" }).click();

  await page.waitForURL((url) => url.href !== originalUrl && /\/lists\/[a-z0-9]+$/.test(url.pathname));
  await expect(page.getByRole("heading", { name: "Packing, ski" })).toBeVisible();
  // Both come along, and both are open: the copy is a list still to do.
  await expect(page.getByText("Toothbrush", { exact: true })).toBeVisible();
  await expect(page.getByText("Charger", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Completed/ })).toHaveCount(0);

  // The original is left exactly as it was.
  await page.goto(originalUrl);
  await expect(page.getByRole("button", { name: "Completed (1)" })).toBeVisible();
});
