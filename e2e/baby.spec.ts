import { ACCOUNTS, expect, test } from "./helpers/fixtures";

/**
 * The baby log on a phone: started from nothing, then written to with the three big
 * tiles' "+", the way it is used at three in the morning.
 */
test.describe("the baby log", () => {
  test.beforeEach(async ({ page, loginAs }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAs(ACCOUNTS.member);
    await page.goto("/baby");
    await page.getByLabel("The baby's name").fill("Ella");
    await page.getByRole("button", { name: "Start the log" }).click();
    await expect(page.getByRole("heading", { name: "Ella", level: 1 })).toBeVisible();
  });

  test("starts and ends a sleep with one button, and says so at the top", { tag: "@smoke" }, async ({ page }) => {
    const sleep = page.locator("[data-baby-add=sleep]");
    await sleep.click();
    await expect(sleep).toHaveAttribute("aria-label", "Awake");
    await expect(page.locator("[data-baby-tile=sleep]")).toContainText("Asleep");
    await expect(page.locator("[data-baby-entry=SLEEP]")).toContainText("Asleep now");

    await sleep.click();
    await expect(sleep).toHaveAttribute("aria-label", "Asleep now");
    await expect(page.locator("[data-baby-tile=sleep]")).toContainText("Awake");
  });

  test("logs a nappy and a bottle, newest first", async ({ page }) => {
    await page.locator("[data-baby-add=diaper]").click();
    const nappy = page.getByRole("dialog", { name: "Nappy" });
    await nappy.getByText("Both", { exact: true }).click();
    await nappy.getByRole("button", { name: "Save" }).click();
    await expect(nappy).toHaveCount(0);
    await expect(page.locator("[data-baby-tile=diaper]")).toContainText("1 today");

    // The bottle's own "+" opens the sheet on the bottle.
    await page.locator("[data-baby-add=bottle]").click();
    const feed = page.getByRole("dialog", { name: "Feed" });
    await feed.getByLabel("Amount in ml").fill("120");
    await feed.getByRole("button", { name: "Save" }).click();
    await expect(feed).toHaveCount(0);

    await expect(page.locator("[data-baby-entry]").first()).toContainText("120 ml");
    await expect(page.locator("[data-baby-tile=bottle]")).toContainText("last at");
  });

  test("keeps the tiles in the order they were dragged into", async ({ page }) => {
    const tiles = page.locator("[data-baby-tile]");
    await expect(tiles.first()).toHaveAttribute("data-baby-tile", "sleep");
    // Held still first, then dragged: a hold is what lifts a tile, a swipe only scrolls.
    const from = (await page.locator("[data-baby-tile=breast]").boundingBox())!;
    const to = (await page.locator("[data-baby-tile=sleep]").boundingBox())!;
    await page.mouse.move(from.x + 20, from.y + from.height - 12);
    await page.mouse.down();
    await page.waitForTimeout(450);
    await page.mouse.move(from.x + 10, from.y + from.height - 12, { steps: 3 });
    await page.mouse.move(to.x + 10, to.y + to.height - 12, { steps: 12 });
    await page.mouse.up();
    await expect(tiles.first()).toHaveAttribute("data-baby-tile", "breast");

    // The person's own: it survives a reload.
    await page.waitForTimeout(500);
    await page.reload();
    await expect(tiles.first()).toHaveAttribute("data-baby-tile", "breast");
    await expect(tiles.nth(1)).toHaveAttribute("data-baby-tile", "sleep");
  });

  test("runs a breast feed's timer that outlives the sheet", async ({ page }) => {
    await page.locator("[data-baby-add=breast]").click();
    const feed = page.getByRole("dialog", { name: "Feed" });
    await feed.getByRole("button", { name: /Left/ }).click();
    await expect(feed.getByRole("button", { name: /Left/ })).toHaveAttribute("aria-pressed", "true");

    // Closed and opened again — or reloaded — the feed is still running.
    await page.reload();
    await expect(page.locator("[data-baby-entry=FEED]")).toContainText("Feeding now");
    await page.locator("[data-baby-add=breast]").click();
    await expect(page.getByRole("dialog", { name: "Feed" }).getByRole("button", { name: /Left/ })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("dialog", { name: "Feed" }).getByRole("button", { name: "Done · save" }).click();
    await expect(page.locator("[data-baby-entry=FEED]")).toContainText("Breastfeeding");
  });

  test("hides a kind that is turned off", async ({ page }) => {
    await page.getByRole("button", { name: "Baby settings" }).click();
    const settings = page.getByRole("dialog", { name: "Baby settings" });
    await settings.getByText("Nappies", { exact: true }).click();
    await settings.getByRole("button", { name: "Save settings" }).click();
    await expect(settings).toHaveCount(0);
    await expect(page.locator("[data-baby-tile=diaper]")).toHaveCount(0);
  });

  test("can be pinned to the tab bar", async ({ page }) => {
    await page.locator("nav.app-bottombar").getByRole("button", { name: "Menu" }).click();
    const drawer = page.getByRole("dialog", { name: "This home and you" });
    await expect(drawer.locator("[data-pins-ready]")).toBeVisible();
    // Dragged by its grip onto the second place, the way the drawer chooses.
    const grip = drawer.getByRole("button", { name: "Move Baby", exact: true });
    await grip.scrollIntoViewIfNeeded();
    await drawer.getByText("In the tab bar", { exact: true }).scrollIntoViewIfNeeded();
    await page.waitForTimeout(100);
    const from = (await grip.boundingBox())!;
    const to = (await drawer.locator('[data-pin-row="lists"]').boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2 - 10, { steps: 3 });
    await page.mouse.move(from.x + from.width / 2, to.y + to.height / 2, { steps: 12 });
    await page.mouse.up();
    await expect(page.locator("nav.app-bottombar").getByRole("link")).toHaveText(["Home", "Food", "Baby"]);
  });
});

test.describe("the baby log's charts", () => {
  test("draw a logged sleep, and switch between a week and a month", async ({ page, loginAs }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAs(ACCOUNTS.member);
    await page.goto("/baby");
    await page.getByLabel("The baby's name").fill("Ella");
    await page.getByRole("button", { name: "Start the log" }).click();
    await page.locator("[data-baby-add=sleep]").click();
    await expect(page.locator("[data-baby-tile=sleep]")).toContainText("Asleep");

    await page.locator("main nav").getByRole("link", { name: "Charts", exact: true }).click();
    await page.waitForURL(/\/baby\?tab=charts$/);
    const charts = page.locator("[data-pager-page=shown]");
    await expect(charts.getByRole("figure", { name: "Sleep around the clock" })).toBeVisible();
    await expect(charts.locator("[data-chart-row]")).toHaveCount(7);

    await charts.getByRole("link", { name: "Month", exact: true }).click();
    await page.waitForURL(/period=month/);
    await expect(page).toHaveURL(/tab=charts/);
    await expect(charts.locator("[data-chart-row]")).toHaveCount(30);
  });

  test("an old address for the charts lands on them", async ({ page, loginAs }) => {
    await loginAs(ACCOUNTS.member);
    await page.goto("/baby");
    await page.getByLabel("The baby's name").fill("Ella");
    await page.getByRole("button", { name: "Start the log" }).click();
    await page.locator("[data-baby-add=sleep]").click();
    await expect(page.locator("[data-baby-tile=sleep]")).toContainText("Asleep");
    await page.goto("/baby/charts?period=month");
    await expect(page).toHaveURL(/\/baby\?period=month&tab=charts$/);
    await expect(page.locator("[data-pager-page=shown] [data-chart-row]")).toHaveCount(30);
  });
});
