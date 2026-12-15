import { ACCOUNTS, expect, openDialog, test } from "./helpers/fixtures";

/**
 * A knitting project: created from the "+", given yarn whose price adds up, and counted
 * on the full-screen counter, whose count is still there after the page is left.
 */
test.beforeEach(async ({ loginAs, page }) => {
  await loginAs(ACCOUNTS.member);
  await page.goto("/knitting");
});

test("a project is created, its yarn priced, and its rows counted", { tag: "@smoke" }, async ({ page }) => {
  await expect(page.getByText("Nothing on the needles yet")).toBeVisible();

  await openDialog(page, "New project");
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Name").fill("Raglan");
  await sheet.getByLabel("Start", { exact: true }).fill("2026-11-01");
  await sheet.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Raglan" })).toBeVisible();

  await page.getByRole("button", { name: "Add yarn" }).click();
  const yarn = page.getByRole("dialog");
  await yarn.getByLabel("Yarn", { exact: true }).fill("Alpaca 2");
  await yarn.getByLabel("Skeins").fill("4");
  await yarn.getByLabel("Price per skein (kr)").fill("54.95");
  await yarn.getByRole("button", { name: "Add yarn" }).click();
  await expect(yarn).toBeHidden();
  await expect(page.locator("[data-knit-total]")).toContainText("219.80 kr");

  await page.getByRole("link", { name: "Count" }).click();
  const tap = page.locator("[data-knit-tap]");
  await tap.click();
  await tap.click();
  await tap.click();
  await expect(tap).toContainText("3");
  await page.getByRole("button", { name: "One back" }).click();
  await expect(tap).toContainText("2");

  await page.getByRole("link", { name: "Close" }).click();
  await expect(page.locator("[data-knit-counter]")).toContainText("2");
  await expect(page.locator("[data-knit-counter]")).toContainText("Last counted today");
});
