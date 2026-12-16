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

test("a PDF pattern is added to a project, read, and the mark kept where it was left", async ({ page }) => {
  const { simplePdf, DEMO_PATTERN_PAGES } = await import("../scripts/simple-pdf");

  await openDialog(page, "New project");
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Name").fill("Raglan");
  await sheet.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Raglan" })).toBeVisible();

  // Pressing "Add a pattern" with no file yet opens the phone's file picker at once.
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Add a pattern" }).click();
  await (await chooser).setFiles({
    name: "Raglan_sweater.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(simplePdf(DEMO_PATTERN_PAGES)),
  });
  const add = page.getByRole("dialog", { name: "Add a pattern" });
  await expect(add.getByLabel("Name", { exact: true })).toHaveValue("Raglan sweater");
  await add.getByRole("button", { name: "Add a yarn" }).click();
  await add.getByLabel("Yarn", { exact: true }).fill("Alpaca 2");
  await add.getByLabel("How much").fill("6 (7) 8 skeins");
  await add.getByRole("button", { name: "Save the pattern" }).click();
  await expect(add).toBeHidden();

  const section = page.locator("[data-knit-project-pattern]");
  await expect(section).toContainText("Raglan sweater");
  await expect(section).toContainText("Alpaca 2 · 6 (7) 8 skeins");

  await section.getByRole("link", { name: "Read" }).click();
  const reader = page.locator("[data-knit-reader]");
  await expect(reader).toContainText("Page 1 of 2");
  await expect(reader.getByText("Tap the line you have got to.")).toBeVisible();

  const second = reader.locator('[data-knit-page="2"]');
  await second.scrollIntoViewIfNeeded();
  await second.click({ position: { x: 100, y: 120 } });
  await expect(second.locator("[data-knit-mark]")).toBeVisible();
  await reader.getByRole("button", { name: "Mark down one line" }).click();
  // Kept on the server once it rests: nothing is left waiting in the browser.
  await expect
    .poll(() => page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("knit-mark:")).length))
    .toBe(0);

  await reader.getByRole("link", { name: "Close" }).click();
  await expect(reader).toBeHidden();
  await section.getByRole("link", { name: "Read" }).click();
  await expect(page.locator('[data-knit-page="2"] [data-knit-mark]')).toBeVisible();
  await expect(page.locator("[data-knit-reader]")).toContainText("Page 2 of 2");
});

test("a PDF shared from another app is kept by the service worker and saved as a pattern", async ({ page }) => {
  const { simplePdf } = await import("../scripts/simple-pdf");
  await page.goto("/patterns");
  await expect(page.getByText("No patterns yet")).toBeVisible();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  // What Android's share menu does: a multipart POST to the manifest's share_target.
  const bytes = Array.from(simplePdf([["# Sophie Scarf", "Slå 3 m op."]]));
  const landed = await page.evaluate(async (data) => {
    const form = new FormData();
    form.append("pattern", new File([new Uint8Array(data)], "Sophie_Scarf.pdf", { type: "application/pdf" }));
    const response = await fetch("/patterns/share/receive", { method: "POST", body: form });
    return new URL(response.url).pathname + new URL(response.url).search;
  }, bytes);
  expect(landed).toBe("/patterns/share");

  await page.goto("/patterns/share");
  const add = page.getByRole("dialog", { name: "Add a pattern" });
  await expect(add.locator("[data-pattern-file]")).toContainText("Sophie_Scarf.pdf");
  await expect(add.getByLabel("Name", { exact: true })).toHaveValue("Sophie Scarf");
  await add.getByRole("button", { name: "Save the pattern" }).click();

  await expect(page.locator("[data-knit-reader]")).toContainText("Page 1 of 1");
  await page.getByRole("link", { name: "Close" }).click();
  await expect(page.locator("[data-knit-pattern]")).toContainText("Sophie Scarf");
});

test("a share the service worker did not catch says so, and offers the picker", async ({ page }) => {
  const response = await page.request.post("/patterns/share/receive", { multipart: { title: "x" }, maxRedirects: 0 });
  expect(response.status()).toBe(303);
  expect(response.headers()["location"]).toContain("/patterns/share?missed=1");
  await page.goto("/patterns/share?missed=1");
  await expect(page.getByText("The file did not come through.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add a pattern" })).toBeVisible();
});

test("a pattern is read into steps, followed in a size, and a step counted to its number", async ({ page }) => {
  const { simplePdf, DEMO_PATTERN_PAGES } = await import("../scripts/simple-pdf");

  await openDialog(page, "New project");
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Name").fill("Raglan");
  await sheet.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Raglan" })).toBeVisible();

  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Add a pattern" }).click();
  await (await chooser).setFiles({
    name: "Raglan.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(simplePdf(DEMO_PATTERN_PAGES)),
  });
  const add = page.getByRole("dialog", { name: "Add a pattern" });
  await add.getByRole("button", { name: "Save the pattern" }).click();
  await expect(add).toBeHidden();

  // The stub (e2e/helpers/anthropic-stub.mjs) reads every PDF as the same three steps.
  await page.getByRole("button", { name: "Read into steps" }).click();
  const steps = page.locator('[data-knit-steps="read"]');
  await expect(steps).toBeVisible();

  await steps.getByRole("button", { name: "Begin at step 1" }).click();
  await expect(steps.locator("[data-knit-step-text]")).toHaveText("Slå 88 (96) 104 m op.");
  await steps.getByRole("radio", { name: "M" }).click();
  await expect(steps.locator("[data-knit-step-text]")).toHaveText("Slå 96 m op.");
  // A Danish pattern's abbreviation, explained in this English household's words.
  await steps.locator('[data-knit-abbr="m"]').click();
  await expect(steps.locator("[data-knit-abbr-meaning]")).toHaveText("m — stitch(es)");

  await steps.getByRole("button", { name: /Next step/ }).click();
  await expect(steps.locator("[data-knit-step-text]")).toHaveText("Gentag udtagningsomgangen i alt 4 gange.");
  await steps.getByRole("button", { name: "Count 4 gange" }).click();

  const tap = page.locator("[data-knit-tap]");
  await expect(page.locator("[data-knit-counter-step]")).toContainText("i alt 4 gange");
  for (let press = 0; press < 4; press += 1) await tap.click();
  await expect(tap).toContainText("4");
  await page.getByRole("button", { name: /On to the next step/ }).click();

  await expect(page.locator("[data-knit-step-text]")).toHaveText("Strik glatstrik i 30 cm.");
  await page.reload();
  await expect(page.locator("[data-knit-step]")).toHaveAttribute("data-knit-step", "2");
  await expect(page.getByRole("radio", { name: "M" })).toHaveAttribute("aria-checked", "true");
});

test("the needles come from the pattern, and all move a size for a looser knitter", async ({ page }) => {
  const { simplePdf, DEMO_PATTERN_PAGES } = await import("../scripts/simple-pdf");
  await openDialog(page, "New project");
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Name").fill("Raglan");
  await sheet.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Raglan" })).toBeVisible();

  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Add a pattern" }).click();
  await (await chooser).setFiles({ name: "Raglan.pdf", mimeType: "application/pdf", buffer: Buffer.from(simplePdf(DEMO_PATTERN_PAGES)) });
  const add = page.getByRole("dialog", { name: "Add a pattern" });
  await add.getByRole("button", { name: "Save the pattern" }).click();
  await expect(add).toBeHidden();
  await page.getByRole("button", { name: "Read into steps" }).click();
  await expect(page.locator('[data-knit-steps="read"]')).toBeVisible();

  await expect(page.getByText("The pattern's gauge: 22 m x 30 omg = 10 x 10 cm")).toBeVisible();
  await expect(page.getByText("3.5 mm circular, 80 cm")).toBeVisible();
  await page.getByRole("button", { name: "A size larger" }).click();
  await expect(page.getByText("3.75 mm circular, 80 cm")).toBeVisible();
  await expect(page.getByText("4.5 mm circular, 80 cm")).toBeVisible();
});

test("a yarn band is scanned into the stash, which says what it can knit", async ({ page }) => {
  await page.goto("/yarn");
  await openDialog(page, "Add yarn");
  const sheet = page.getByRole("dialog");
  // Any picture: the stub reads every one as the same band.
  const picture = await page.screenshot();
  await sheet.getByLabel("Scan the band").setInputFiles({ name: "band.png", mimeType: "image/png", buffer: picture });
  await expect(sheet.getByText("Filled in from the band — check it before saving.")).toBeVisible();
  await expect(sheet.getByLabel("Yarn", { exact: true })).toHaveValue("Isager Alpaca 2");
  await expect(sheet.getByLabel("Colour")).toHaveValue("2s");
  await expect(sheet.getByLabel("Dye lot")).toHaveValue("1184");
  await sheet.getByRole("button", { name: "Add yarn" }).click();
  await expect(sheet).toBeHidden();

  const row = page.locator("[data-stash-yarn]");
  await expect(row).toContainText("Isager Alpaca 2");
  await expect(row).toContainText("2s · dye lot 1184");
  await expect(page.locator("[data-can-knit]")).toContainText("What can I knit?");
});

test("an abbreviation of one's own is kept, the way the glossary matches it", async ({ page }) => {
  await page.goto("/knitting/abbreviations");
  await openDialog(page, "Add abbreviation");
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Abbreviation").fill("Slå");
  await sheet.getByLabel("Meaning").fill("cast on");
  await sheet.getByRole("button", { name: "Add abbreviation" }).click();
  await expect(sheet).toBeHidden();
  await expect(page.locator("[data-knit-abbr-row]")).toContainText("slå");
});
