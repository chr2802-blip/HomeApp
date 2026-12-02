import { ACCOUNTS, expect, test } from "./helpers/fixtures";

/**
 * The baby's milestones: the third tab on `/baby`, whose "+" writes a milestone straight
 * away, a suggested first chosen with one press, and the card it leaves on the timeline.
 */
test.describe("baby milestones", () => {
  test.beforeEach(async ({ page, loginAs }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAs(ACCOUNTS.member);
    await page.goto("/baby");
    await page.getByLabel("The baby's name").fill("Ella");
    await page.getByRole("button", { name: "Start the log" }).click();
    await expect(page.getByRole("heading", { name: "Ella", level: 1 })).toBeVisible();
  });

  test("a suggested first is written down from the milestones tab and drawn on the timeline", { tag: "@smoke" }, async ({ page }) => {
    await page.getByRole("link", { name: "Milestones" }).click();
    await expect(page).toHaveURL(/\/baby\?tab=milestones$/);
    await expect(page.getByText("No milestones yet")).toBeVisible();

    await page.getByRole("button", { name: "New milestone" }).click();
    const sheet = page.getByRole("dialog", { name: "New milestone" });
    // The rows of chips and icons scroll inside themselves; the sheet never scrolls sideways
    // (a fieldset is as wide as its content unless told otherwise, and took the sheet with it).
    const overflow = await sheet.evaluate((root) =>
      [...root.querySelectorAll("*")].filter((el) => {
        const style = getComputedStyle(el);
        // A visually hidden input (sr-only) is one pixel wide by design.
        return el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1 && style.overflowX !== "visible" && !(el as HTMLElement).dataset.sideways;
      }).map((el) => `${el.tagName}.${el.className} ${el.scrollWidth}>${el.clientWidth}`),
    );
    expect(overflow).toEqual([]);
    await sheet.getByRole("button", { name: "First tooth" }).click();
    await expect(sheet.getByLabel("What happened")).toHaveValue("First tooth");
    await sheet.getByLabel("A few words more").fill("Bottom middle.");
    await sheet.getByRole("button", { name: "Save milestone" }).click();
    await expect(sheet).toHaveCount(0);

    const card = page.locator("[data-milestone]");
    await expect(card).toHaveCount(1);
    await expect(card).toContainText("First tooth");
    await expect(card).toContainText("Bottom middle.");
    // Nobody chose a face, so the title's own is guessed.
    await expect(card).toContainText("🦷");
    await expect(page).toHaveURL(/\/baby\?tab=milestones$/);
  });

  test("a day still to come is refused, and the sheet keeps what was typed", async ({ page }) => {
    await page.goto("/baby?tab=milestones");
    await page.getByRole("button", { name: "New milestone" }).click();
    const sheet = page.getByRole("dialog", { name: "New milestone" });
    await sheet.getByLabel("What happened").fill("Sat up alone");
    // The field's own max would stop a browser submit; take it off to ask the server.
    await sheet.getByLabel("Day").evaluate((el: HTMLInputElement) => el.removeAttribute("max"));
    await sheet.getByLabel("Day").fill("2099-01-01");
    await sheet.getByRole("button", { name: "Save milestone" }).click();
    await expect(sheet.getByText("That day has not come yet.")).toBeVisible();
    await expect(sheet.getByLabel("What happened")).toHaveValue("Sat up alone");
  });

  test("a big milestone is drawn large, made ordinary from its three dots, and is all \"Only the big ones\" keeps", async ({ page }) => {
    await page.goto("/baby?tab=milestones");
    const write = async (title: string, big: boolean) => {
      await page.getByRole("button", { name: "New milestone" }).click();
      const sheet = page.getByRole("dialog", { name: "New milestone" });
      await sheet.getByLabel("What happened").fill(title);
      if (big) await sheet.getByRole("checkbox", { name: "A big milestone" }).check();
      await sheet.getByRole("button", { name: "Save milestone" }).click();
      await expect(sheet).toHaveCount(0);
    };
    await write("Laughed out loud", false);
    // No big one yet, so there is nothing to narrow to.
    await expect(page.getByRole("button", { name: "Only the big ones" })).toHaveCount(0);
    await write("First steps", true);

    const steps = page.locator("[data-milestone]", { hasText: "First steps" });
    await expect(steps).toHaveAttribute("data-big", "true");
    await expect(page.locator("[data-big]")).toHaveCount(1);

    await page.getByRole("button", { name: "Only the big ones" }).click();
    await expect(page.locator("[data-milestone]")).toHaveCount(1);
    await expect(page.locator("[data-milestone]")).toContainText("First steps");
    await page.getByRole("button", { name: "Only the big ones" }).click();
    await expect(page.locator("[data-milestone]")).toHaveCount(2);

    // And back to an ordinary one from the three dots.
    const dots = page.getByRole("button", { name: "Actions for First steps" });
    await expect(dots).toHaveAttribute("data-ready", "true");
    await dots.click();
    await page.getByRole("menuitem", { name: "Make it an ordinary one" }).click();
    await expect(page.locator("[data-big]")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Only the big ones" })).toHaveCount(0);
  });
});
