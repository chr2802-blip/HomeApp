import { ACCOUNTS, expect, test } from "./helpers/fixtures";
import { HOME_NAME, prisma } from "./helpers/database";
import { dueAtOn, shiftDay, todayInZone } from "../src/lib/time";

/**
 * The household's holiday: booked on `/tasks` by an admin, it takes the due jobs off the
 * front page until the day the home is home again — and then offers to spread the jobs
 * that fell due meanwhile over the week rather than leave them all on the first day.
 */
async function seed() {
  const home = await prisma().home.findFirstOrThrow({ where: { name: HOME_NAME } });
  const owner = await prisma().user.findFirstOrThrow({ where: { email: ACCOUNTS.admin.email } });
  const today = todayInZone();
  for (const [title, ago] of [["Bins", 5], ["Floors", 4], ["Bathroom", 3]] as const) {
    await prisma().task.create({
      data: { homeId: home.id, createdById: owner.id, title, intervalDays: 7, nextDueAt: dueAtOn(shiftDay(today, -ago))! },
    });
  }
  return home;
}

test("a holiday takes the jobs off the front page, and coming home offers to spread them", async ({ page, loginAs }) => {
  const home = await seed();

  // Only the home's admins book one: it silences everybody's reminders.
  await loginAs(ACCOUNTS.member);
  await page.goto("/tasks");
  await expect(page.getByRole("heading", { name: "Tasks", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Holiday" })).toHaveCount(0);

  await loginAs(ACCOUNTS.admin);
  await page.goto("/tasks");
  await page.getByRole("button", { name: "Holiday" }).click();
  const sheet = page.getByRole("dialog", { name: "Going on holiday" });
  await sheet.getByRole("button", { name: "Start holiday" }).click();
  await expect(sheet).toBeHidden();
  const away = page.getByRole("region", { name: "On holiday" });
  await expect(away).toContainText("Home again");

  await page.goto("/dashboard");
  await expect(page.getByText(/^Enjoy the holiday · home again /)).toBeVisible();
  await expect(page.getByRole("button", { name: "Done", exact: true })).toHaveCount(0);
  // With nothing else to show today, the holiday's own card stands there.
  await expect(away).toContainText("Home again");
  await expect(page.getByText("Nothing needs doing today. Enjoy it.")).toHaveCount(0);

  // Home early, from the front page: the homecoming follows at once.
  await away.getByRole("button", { name: "We are home" }).click();
  const back = page.getByRole("region", { name: "Welcome home" });
  await expect(back).toContainText("3 jobs fell due while you were away.");
  await back.getByRole("button", { name: "Spread over the week" }).click();
  await expect(back).toBeHidden();

  const due = await prisma().task.findMany({ where: { homeId: home.id }, select: { nextDueAt: true } });
  const days = new Set(due.map((task) => task.nextDueAt.toISOString().slice(0, 10)));
  expect(days.size).toBe(3);
  expect(due.every((task) => task.nextDueAt >= dueAtOn(todayInZone())!)).toBe(true);
});

test("no thanks leaves the jobs where they were", async ({ page, loginAs }) => {
  const home = await seed();
  await prisma().home.update({ where: { id: home.id }, data: { homeAgainOn: todayInZone() } });

  await loginAs(ACCOUNTS.member);
  await page.goto("/dashboard");
  const back = page.getByRole("region", { name: "Welcome home" });
  await back.getByRole("button", { name: "No thanks" }).click();
  await expect(back).toBeHidden();
  expect((await prisma().home.findUniqueOrThrow({ where: { id: home.id } })).homeAgainOn).toBeNull();
  await expect(page.getByText(/days overdue/).first()).toBeVisible();
});

test("the front page's holiday card gives way to a planned dinner, and only an admin can end the holiday there", async ({ page, loginAs }) => {
  const home = await seed();
  await prisma().home.update({ where: { id: home.id }, data: { homeAgainOn: shiftDay(todayInZone(), 3) } });

  await loginAs(ACCOUNTS.member);
  await page.goto("/dashboard");
  const away = page.getByRole("region", { name: "On holiday" });
  await expect(away).toBeVisible();
  await expect(away.getByRole("button", { name: "We are home" })).toHaveCount(0);

  const recipe = await prisma().recipe.create({
    data: {
      homeId: home.id,
      createdById: (await prisma().user.findFirstOrThrow({ where: { email: ACCOUNTS.admin.email } })).id,
      title: "Lasagne",
      ingredients: "Something",
      instructions: "Cook it.",
    },
  });
  await prisma().mealPlan.create({ data: { homeId: home.id, date: todayInZone(), recipeId: recipe.id } });
  await page.reload();
  await expect(page.getByText("Lasagne")).toBeVisible();
  await expect(page.getByText(/^Enjoy the holiday · home again /)).toBeVisible();
  await expect(away).toHaveCount(0);
});
