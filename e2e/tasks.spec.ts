import { ACCOUNTS, clickAndConfirm, expect, openDialog, openMenu, test } from "./helpers/fixtures";
import type { Page } from "@playwright/test";
import { dueAtDaysFrom, formatInZone } from "../src/lib/time";

/** A task is edited from the three dots on its own page; its row carries none. */
async function openTask(page: Page, title: string) {
  if (!/\/tasks\/[^/]+$/.test(new URL(page.url()).pathname)) await openTaskPage(page, title);
  await openMenu(page, { label: title });
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
}

/** Saves the open edit sheet and goes back to the list, where the rows are. */
async function saveAndReturn(page: Page) {
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.goto("/tasks");
}

/** Pressing a task's row opens its own page. */
async function openTaskPage(page: Page, title: string) {
  await page.getByRole("link", { name: new RegExp(`^${title}`) }).click();
  await page.waitForURL(/\/tasks\/[^/]+$/);
  await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
}

/** The row's own Done, not the "Done (n)" fold of finished tasks. */
function doneButton(page: Page) {
  return page.getByRole("button", { name: "Done", exact: true });
}

/** The one line a row says about a task, beside its name. */
function row(page: Page, title: string) {
  return page.getByRole("link", { name: new RegExp(`^${title}`) });
}

test.beforeEach(async ({ loginAs, page }) => {
  await loginAs(ACCOUNTS.member);
  await page.goto("/tasks");
});

async function addTask(
  page: Parameters<typeof openDialog>[0],
  options: {
    title: string;
    intervalDays?: string;
    notes?: string;
    assignTo?: string;
    /** A one-off: the repeat picker is set to "Just once" and takes the interval away. */
    once?: boolean;
  },
) {
  await openDialog(page, "New task");
  await page.getByLabel("Task", { exact: true }).fill(options.title);
  if (options.once) {
    await page.getByLabel("Repeat", { exact: true }).selectOption({ label: "Just once" });
  }
  if (options.intervalDays) {
    await page.getByLabel("Repeat every (days)").fill(options.intervalDays);
  }
  if (options.notes) {
    await page.getByLabel("Notes (optional)").fill(options.notes);
  }
  if (options.assignTo) {
    await page.getByLabel("Assigned to").selectOption({ label: options.assignTo });
  }
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByText(options.title, { exact: true })).toBeVisible();
}

test("the empty state says there are no tasks", async ({ page }) => {
  await expect(page.getByText("No chores written down yet. Lucky you — or add the first one above.")).toBeVisible();
});

test("a new task appears as due today, and its page says the rest", { tag: "@smoke" }, async ({ page }) => {
  await addTask(page, { title: "Water the plants", intervalDays: "7", notes: "Both windowsills" });

  await expect(row(page, "Water the plants")).toContainText("Due today · Every 7 days");
  // The notes and the history are the task's own page's to say, not the row's.
  await expect(page.getByText("Both windowsills")).toBeHidden();

  await openTaskPage(page, "Water the plants");
  await expect(page.getByText("Both windowsills")).toBeVisible();
  await expect(page.getByText("Not yet")).toBeVisible();
});

test("completing a task reschedules it and records the completion", { tag: "@smoke" }, async ({ page }) => {
  await addTask(page, { title: "Change the filter", intervalDays: "30" });
  await expect(page.getByText("Due today")).toBeVisible();

  await doneButton(page).click();

  // Due today becomes a date 30 days out, and the task's page notes today's completion.
  await expect(page.getByText("Due today")).toBeHidden();
  await openTaskPage(page, "Change the filter");
  await expect(page.getByText("Not yet")).toBeHidden();
});

test("a task can be marked done from its own page", { tag: "@smoke" }, async ({ page }) => {
  await addTask(page, { title: "Change the filter", intervalDays: "30" });
  await openTaskPage(page, "Change the filter");
  await expect(page.getByText("Not yet")).toBeVisible();

  await page.getByRole("button", { name: "Mark done" }).click();

  await expect(page.getByText("Not yet")).toBeHidden();
  await expect(page.getByText("Due today")).toBeHidden();
});

test("a task deleted from its own page goes back to the tasks", async ({ page }) => {
  await addTask(page, { title: "Doomed task" });
  await openTaskPage(page, "Doomed task");

  await openMenu(page, { label: "Doomed task" });
  await clickAndConfirm(page, "Delete");

  await page.waitForURL(/\/tasks$/);
  await expect(page.getByText("No chores written down yet. Lucky you — or add the first one above.")).toBeVisible();
});

test("pressing a task on the dashboard opens its page", async ({ page }) => {
  await addTask(page, { title: "Water the plants", notes: "Both windowsills" });

  await page.goto("/dashboard");
  await openTaskPage(page, "Water the plants");
  await expect(page.getByText("Both windowsills")).toBeVisible();
});

test("the dashboard says how much of today's work is behind you", async ({ page }) => {
  await addTask(page, { title: "Change the filter", intervalDays: "30" });
  await addTask(page, { title: "Water the plants", intervalDays: "7" });

  await page.goto("/dashboard");
  // Two jobs due today and neither done.
  await expect(page.getByText("Today · 0 of 2 jobs done")).toBeVisible();

  await page.goto("/tasks");
  await doneButton(page).first().click();
  await expect(page.getByText("Due today")).toHaveCount(1);

  await page.goto("/dashboard");
  // One done, one still owed. A task booked in for next month is not owed today, which
  // is why the total stays two rather than climbing with the household's whole list.
  await expect(page.getByText("Today · 1 of 2 jobs done")).toBeVisible();
});

test("a task can be edited", async ({ page }) => {
  await addTask(page, { title: "Old title", intervalDays: "7" });

  await openTask(page, "Old title");
  await page.getByLabel("Task", { exact: true }).fill("New title");
  await page.getByLabel("Repeat every (days)").fill("14");
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(page.getByRole("heading", { name: "New title", level: 1 })).toBeVisible();
  await expect(page.getByText("Every 14 days")).toBeVisible();
});

test("a task's row carries no three dots, only Done", async ({ page }) => {
  await addTask(page, { title: "Bins", intervalDays: "7" });

  await expect(page.getByRole("button", { name: "Actions for Bins" })).toHaveCount(0);
  await expect(doneButton(page)).toBeVisible();
});

test("a due task can be put off until tomorrow from its own page", async ({ page }) => {
  await addTask(page, { title: "Bins", intervalDays: "7" });
  await openTaskPage(page, "Bins");

  await page.getByRole("button", { name: "Snooze to tomorrow" }).click();

  await expect(page.getByText("Due tomorrow")).toBeVisible();
  // Put off, not done: the task still repeats, and still has never been completed.
  await expect(page.getByText("Every 7 days")).toBeVisible();
  await expect(page.getByText("Not yet")).toBeVisible();
  // Tomorrow is not today, so there is nothing left to put off.
  await expect(page.getByRole("button", { name: "Snooze to tomorrow" })).toHaveCount(0);
});

test("a task due later is not offered a snooze, which would bring it forward", async ({ page }) => {
  await openDialog(page, "New task");
  await page.getByLabel("Task", { exact: true }).fill("Boiler service");
  await page.getByLabel("Repeat every (days)").fill("365");
  await page.getByLabel("Due date").fill(formatInZone(dueAtDaysFrom(30), "yyyy-MM-dd"));
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByText("Boiler service", { exact: true })).toBeVisible();

  await openTaskPage(page, "Boiler service");
  await expect(page.getByRole("button", { name: "Mark done" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Snooze to tomorrow" })).toHaveCount(0);
});

test("a task put off from its page leaves the dashboard", async ({ page }) => {
  await addTask(page, { title: "Bins", intervalDays: "7" });

  await page.goto("/dashboard");
  await expect(page.getByText("Due today")).toBeVisible();
  await expect(page.getByRole("button", { name: "Actions for Bins" })).toHaveCount(0);

  await openTaskPage(page, "Bins");
  await page.getByRole("button", { name: "Snooze to tomorrow" }).click();
  await expect(page.getByText("Due tomorrow")).toBeVisible();

  // Off today's plate, and so off the dashboard: it shows only what is due today or
  // overdue.
  await page.goto("/dashboard");
  await expect(page.getByText("Bins")).toBeHidden();
});

test("an overdue task is flagged", async ({ page }) => {
  await openDialog(page, "New task");
  await page.getByLabel("Task", { exact: true }).fill("Overdue task");
  await page.getByLabel("Repeat every (days)").fill("7");

  // Counted on the household's clock, which is what the app labels against. Deriving
  // this from toISOString() would use UTC and drift by a day near local midnight.
  await page.getByLabel("Due date").fill(formatInZone(dueAtDaysFrom(-3), "yyyy-MM-dd"));

  await page.getByRole("button", { name: "Add task" }).click();

  await expect(page.getByText("3 days overdue")).toBeVisible();
});

test("the browser blocks an interval below the allowed minimum", async ({ page }) => {
  await openDialog(page, "New task");
  await page.getByLabel("Task", { exact: true }).fill("Bad interval");
  await page.getByLabel("Repeat every (days)").fill("0");
  await page.getByRole("button", { name: "Add task" }).click();

  // min={1} on the input stops the submit, so the dialog stays open.
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("a task is everyone's until somebody is named", async ({ page }) => {
  await addTask(page, { title: "Bins" });

  await expect(row(page, "Bins")).not.toContainText(ACCOUNTS.admin.name);

  await openTask(page, "Bins");
  await page.getByLabel("Assigned to").selectOption({ label: ACCOUNTS.admin.name });
  await saveAndReturn(page);

  await expect(row(page, "Bins")).toContainText(ACCOUNTS.admin.name);
});

test("a task can be handed back to the whole home", async ({ page }) => {
  await addTask(page, { title: "Bins", assignTo: ACCOUNTS.admin.name });
  await expect(row(page, "Bins")).toContainText(ACCOUNTS.admin.name);

  await openTask(page, "Bins");
  await page.getByLabel("Assigned to").selectOption({ label: "Everyone in the home" });
  await saveAndReturn(page);

  await expect(row(page, "Bins")).not.toContainText(ACCOUNTS.admin.name);
});

test("the dashboard separates what is yours from what is somebody else's", async ({ page }) => {
  await addTask(page, { title: "Everybody task" });
  await addTask(page, { title: "My task", assignTo: ACCOUNTS.member.name });
  await addTask(page, { title: "Ada's task", assignTo: ACCOUNTS.admin.name });

  await page.goto("/dashboard");

  const mine = page.locator("section").filter({ has: page.getByRole("heading", { name: "Due for you" }) });
  const theirs = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Due for someone else" }) });

  // An unassigned task is the household's, which includes the person looking at it.
  await expect(mine.getByText("Everybody task")).toBeVisible();
  await expect(mine.getByText("My task")).toBeVisible();
  await expect(mine.getByText("Ada's task")).toBeHidden();

  // Somebody else's is information rather than a job, so it is folded away with its
  // count on the heading — what is due for *you* is what the first screen is for.
  const fold = theirs.getByRole("button", { name: /Due for someone else/ });
  await expect(fold).toHaveText(/Due for someone else \(1\)/);
  await expect(fold).toHaveAttribute("aria-expanded", "false");
  await expect(theirs.getByText("Ada's task")).toBeHidden();

  await fold.click();
  await expect(theirs.getByText("Ada's task")).toBeVisible();
  await expect(theirs.getByText(ACCOUNTS.admin.name)).toBeVisible();
});

test("the second section stays away when nothing is due for anybody else", async ({ page }) => {
  await addTask(page, { title: "Everybody task" });

  await page.goto("/dashboard");

  await expect(page.getByRole("heading", { name: "Due for you" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Due for someone else" })).toBeHidden();
});

test("anyone can complete a task that names somebody else", async ({ page }) => {
  await addTask(page, { title: "Ada's task", intervalDays: "30", assignTo: ACCOUNTS.admin.name });

  // Naming somebody decides who is reminded, not who is allowed to do the job.
  await doneButton(page).click();

  await expect(page.getByText("Due today")).toBeHidden();
  await expect(row(page, "Ada's task")).toContainText(ACCOUNTS.admin.name);
});

test("pressing a row opens that task and no other", async ({ page }) => {
  await addTask(page, { title: "Water the plants" });
  await addTask(page, { title: "Descale the kettle", intervalDays: "90" });

  await openTaskPage(page, "Descale the kettle");
  await expect(page.getByText("Every 90 days")).toBeVisible();

  await openTask(page, "Descale the kettle");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Task", { exact: true })).toHaveValue("Descale the kettle");
  await expect(dialog.getByLabel("Repeat every (days)")).toHaveValue("90");
});

test("marking a task done does not leave the list", async ({ page }) => {
  await addTask(page, { title: "Water the plants", intervalDays: "30" });

  await doneButton(page).click();

  await expect(page.getByText("Due today")).toBeHidden();
  await expect(page).toHaveURL(/\/tasks$/);
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("a one-off is added with no interval to give", { tag: "@smoke" }, async ({ page }) => {
  await openDialog(page, "New task");
  await page.getByLabel("Task", { exact: true }).fill("Book the plumber");
  await page.getByLabel("Repeat", { exact: true }).selectOption({ label: "Just once" });

  // There is no interval to fill in, which is the point: the field goes away rather
  // than sitting there greyed out.
  await expect(page.getByLabel("Repeat every (days)")).toBeHidden();

  await page.getByRole("button", { name: "Add task" }).click();

  await expect(row(page, "Book the plumber")).toContainText("Due today · One-off");
});

test("the done list stays away until a one-off is finished, and then stays folded", async ({
  page,
}) => {
  await addTask(page, { title: "Book the plumber", once: true });

  await expect(page.getByRole("heading", { name: "Done" })).toBeHidden();

  await doneButton(page).click();

  await expect(page.getByRole("heading", { name: "Done" })).toBeVisible();
  await expect(page.getByText("Everything is done. Feet up — you have earned it.")).toBeVisible();

  // What is finished is kept, not shown: it opens on request rather than pushing what
  // is still to do down the page.
  const section = page.getByRole("button", { name: "Done (1)" });
  await expect(section).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByText("Book the plumber", { exact: true })).toBeHidden();

  await section.click();
  await expect(page.getByText("Book the plumber", { exact: true })).toBeVisible();
});

test("a finished one-off can be brought back exactly as it was", async ({ page }) => {
  await addTask(page, { title: "Book the plumber", once: true });
  await doneButton(page).click();
  await expect(page.getByRole("heading", { name: "Done" })).toBeVisible();

  // The way back is inside the folded section, with the task it belongs to.
  await page.getByRole("button", { name: "Done (1)" }).click();
  await page.getByRole("button", { name: "Reopen" }).click();

  await expect(page.getByRole("heading", { name: "Done" })).toBeHidden();
  await expect(page.getByText("Due today")).toBeVisible();
});

test("completing a recurring task leaves the done list empty", async ({ page }) => {
  // A recurring task is never finished: it books itself in again rather than moving to
  // the bottom of the page.
  await addTask(page, { title: "Water the plants", intervalDays: "30" });

  await doneButton(page).click();

  await expect(page.getByText("Due today")).toBeHidden();
  await expect(page.getByRole("heading", { name: "Done" })).toBeHidden();
});

test("a recurring task can be turned into a one-off", async ({ page }) => {
  await addTask(page, { title: "Water the plants", intervalDays: "30" });

  await openTask(page, "Water the plants");
  await page.getByLabel("Repeat", { exact: true }).selectOption({ label: "Just once" });
  await saveAndReturn(page);

  await expect(row(page, "Water the plants")).toContainText("One-off");
  await expect(row(page, "Water the plants")).not.toContainText("Every 30 days");
});

test("a one-off due for somebody else shows on the dashboard like any other", async ({ page }) => {
  await addTask(page, { title: "Book the plumber", once: true, assignTo: ACCOUNTS.admin.name });

  await page.goto("/dashboard");

  const theirs = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Due for someone else" }) });

  // Folded away like everything else that is due for somebody else, and the same card
  // once it is opened — a one-off is not a different kind of thing here.
  await theirs.getByRole("button", { name: /Due for someone else/ }).click();
  await expect(theirs.getByText("Book the plumber")).toBeVisible();
  await expect(theirs.getByText("One-off", { exact: false })).toBeVisible();
});

test("a one-off that has been done drops off the dashboard", async ({ page }) => {
  await addTask(page, { title: "Book the plumber", once: true });
  await doneButton(page).click();
  await expect(page.getByRole("heading", { name: "Done" })).toBeVisible();

  await page.goto("/dashboard");

  await expect(page.getByText("Book the plumber")).toBeHidden();
  await expect(page.getByRole("heading", { name: "Due for you" })).toBeHidden();
});

test.describe("searching the tasks", () => {
  /** Types into the box, retrying until React has hydrated enough to filter on it. */
  async function search(page: Page, text: string, shown: string[], hidden: string[]) {
    await expect(async () => {
      await page.getByLabel("Search tasks").fill(text);
      for (const title of shown) await expect(row(page, title)).toBeVisible({ timeout: 1000 });
      for (const title of hidden) await expect(row(page, title)).toBeHidden({ timeout: 1000 });
    }).toPass({ timeout: 20_000 });
  }

  test("narrows the tasks by name, notes or who they are for", async ({ page }) => {
    await addTask(page, { title: "Water the plants" });
    await addTask(page, { title: "Descale the kettle", notes: "Vinegar under the sink" });
    await addTask(page, { title: "Take the bins out", assignTo: ACCOUNTS.admin.name });

    await search(page, "PLANTS", ["Water the plants"], ["Descale the kettle", "Take the bins out"]);
    await search(page, "vinegar", ["Descale the kettle"], ["Water the plants", "Take the bins out"]);
    await search(page, ACCOUNTS.admin.name.toLowerCase(), ["Take the bins out"], ["Water the plants", "Descale the kettle"]);
    await search(page, "", ["Water the plants", "Descale the kettle", "Take the bins out"], []);
  });

  test("says so when nothing matches", async ({ page }) => {
    await addTask(page, { title: "Water the plants" });

    await search(page, "nonsense", [], ["Water the plants"]);
    await expect(page.getByText("No task matches “nonsense”.")).toBeVisible();
  });

  test("counts only the matching finished tasks on the fold", async ({ page }) => {
    // One at a time: each is the only open task when its Done is pressed.
    for (const title of ["Book the chimney sweep", "Return the drill"]) {
      await addTask(page, { title, once: true });
      await doneButton(page).click();
      await expect(doneButton(page)).toBeHidden();
    }
    await expect(page.getByRole("button", { name: "Done (2)" })).toBeVisible();

    await expect(async () => {
      await page.getByLabel("Search tasks").fill("drill");
      await expect(page.getByRole("button", { name: "Done (1)" })).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 20_000 });
  });
});

test("Analyse gives every job its best day, and Move all spreads them out", async ({ page }) => {
  // Three weekly jobs, all due today: the same weekday every week.
  for (const title of ["Bins", "Bathroom", "Floors"]) {
    await addTask(page, { title, intervalDays: "7" });
  }

  await page.getByRole("button", { name: "Analyse" }).click();
  const sheet = page.getByRole("dialog", { name: "How the jobs fall" });
  await expect(sheet.getByText(/Busiest day: .* with 3 jobs/)).toBeVisible();
  // One stays, two move — and the one staying is said, not left out.
  await expect(sheet.getByRole("button", { name: "Move", exact: true })).toHaveCount(2);
  await expect(sheet.getByText(/^Stays on /)).toHaveCount(1);

  await sheet.getByRole("button", { name: "Move all 2 jobs" }).click();
  // Worked out again once the page is: one a day, nothing left worth moving.
  await expect(sheet.getByText(/Busiest day: .* with 1 job$/)).toBeVisible();
  await expect(sheet.getByText("The jobs are spread evenly. Nothing worth moving.")).toBeVisible();
});
