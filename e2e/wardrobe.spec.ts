import { ACCOUNTS, expect, openDialog, openMenu, test } from "./helpers/fixtures";

/** A person's wardrobe: added from the "+", drawn three to a row, corrected behind the dots. */
test.beforeEach(async ({ loginAs, page }) => {
  await loginAs(ACCOUNTS.member);
  await page.goto("/wardrobe");
});

test("a piece of clothing is added, shown with its price, and edited", async ({ page }) => {
  await expect(page.getByText("Your wardrobe is empty")).toBeVisible();

  await openDialog(page, "Add clothes");
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("What is it?").fill("Wool coat");
  await sheet.getByText("Coats", { exact: true }).click();
  await sheet.getByText("Winter", { exact: true }).click();
  await sheet.getByLabel("Price (kr)").fill("2499");
  await sheet.getByRole("button", { name: "Add", exact: true }).click();
  await expect(sheet).toBeHidden();

  const card = page.locator("[data-wardrobe-piece]", { hasText: "Wool coat" });
  await expect(card).toContainText("2,499 kr");
  await expect(card).toContainText("Winter");

  await openMenu(page, { label: "Wool coat" });
  await page.getByRole("menuitem", { name: "Edit" }).click();
  const edit = page.getByRole("dialog");
  await edit.getByText("Work", { exact: true }).click();
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(edit).toBeHidden();
  await expect(card).toContainText("Work");
});

test("a price that cannot be read is refused, and what was typed stays", async ({ page }) => {
  await openDialog(page, "Add clothes");
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("What is it?").fill("Scarf");
  await sheet.getByLabel("Price (kr)").fill("cheap");
  await sheet.getByRole("button", { name: "Add", exact: true }).click();
  await expect(sheet.getByText("Write the price as a number of kroner.")).toBeVisible();
  await expect(sheet.getByLabel("What is it?")).toHaveValue("Scarf");
});
