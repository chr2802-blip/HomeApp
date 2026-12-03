import { ACCOUNTS, expect, test } from "./helpers/fixtures";

/**
 * The baby's growth: the fourth tab on `/baby`, where a measurement is written down, drawn
 * on three charts against the WHO's curves, opened across the screen, and listed behind
 * one button.
 */
test.describe("baby growth", () => {
  test.beforeEach(async ({ page, loginAs }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAs(ACCOUNTS.member);
    await page.goto("/baby");
    await page.getByLabel("The baby's name").fill("Ella");
    await page.getByRole("button", { name: "Start the log" }).click();
    await expect(page.getByRole("heading", { name: "Ella", level: 1 })).toBeVisible();
  });

  test("a measurement is drawn with its percentile, opens across the screen, and is listed behind a button", async ({ page }) => {
    await page.goto("/baby?tab=growth");
    await expect(page.getByText("No measurements yet")).toBeVisible();
    // No birthday yet: the curves cannot be drawn, and the tab says so.
    await expect(page.getByText("Add Ella's birthday")).toBeVisible();

    await page.goto("/baby");
    await page.getByRole("button", { name: "Baby settings" }).click();
    const settings = page.getByRole("dialog", { name: "Baby settings" });
    await settings.getByLabel("Birthday").fill("2025-06-01");
    await settings.getByText("Girl", { exact: true }).click();
    await settings.getByRole("button", { name: "Save settings" }).click();
    await expect(settings).toHaveCount(0);
    await page.goto("/baby?tab=growth");

    await page.getByRole("button", { name: "New measurement" }).click();
    const sheet = page.getByRole("dialog", { name: "New measurement" });
    await sheet.getByLabel("Day measured").fill("2026-06-01");
    await sheet.getByLabel("Weight (kg)").fill("8,9");
    await sheet.getByLabel("Length (cm)").fill("74");
    await sheet.getByRole("button", { name: "Save measurement" }).click();
    await expect(sheet).toHaveCount(0);

    // A 12-month girl at 8.9 kg and 74 cm sits near the WHO's middle on both.
    const weight = page.locator("[data-growth-chart=weight]");
    await expect(weight).toContainText("8.900 kg");
    const percentile = Number(await weight.locator("[data-percentile]").getAttribute("data-percentile"));
    expect(percentile).toBeGreaterThan(40);
    expect(percentile).toBeLessThan(60);
    await expect(page.locator("[data-growth-chart=head] svg")).toHaveCount(0);

    // Pressed, the chart opens across the screen; back closes it and stays on the tab.
    await weight.click();
    const zoom = page.getByRole("dialog", { name: "Weight" });
    // The card's own copy is lifted while it turns, and goes; the open view stays.
    const open = zoom.locator(".chart-zoomed");
    await expect(open.locator("svg[role=img]")).toBeVisible();
    await expect(zoom.locator("[data-chart-ghost]")).toHaveCount(0);
    // A point pressed in the open chart says what it is beside the title.
    await open.locator("circle[data-tip]").last().click();
    await expect(zoom.locator("[data-chart-tip]")).toContainText("kg");
    await expect(zoom.locator("[data-chart-tip]")).toContainText("percentile");
    await page.goBack();
    await expect(zoom).toHaveCount(0);
    await expect(page).toHaveURL(/\/baby\?tab=growth$/);

    await page.getByRole("button", { name: /Measurements · 1/ }).click();
    const list = page.getByRole("dialog", { name: "All measurements" });
    await expect(list.locator('[data-growth-row="2026-06-01"]')).toContainText("Weight 8.900 kg");
  });

  test("a weight typed in grams is refused, and the sheet keeps what was typed", async ({ page }) => {
    await page.goto("/baby?tab=growth");
    await page.getByRole("button", { name: "New measurement" }).click();
    const sheet = page.getByRole("dialog", { name: "New measurement" });
    await sheet.getByLabel("Weight (kg)").fill("8900");
    await sheet.getByRole("button", { name: "Save measurement" }).click();
    await expect(sheet.getByText("Weight is in kg, e.g. 7.45")).toBeVisible();
    await expect(sheet.getByLabel("Weight (kg)")).toHaveValue("8900");
  });
});
