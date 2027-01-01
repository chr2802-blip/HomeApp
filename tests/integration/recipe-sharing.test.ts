import { beforeEach, describe, expect, it, vi } from "vitest";

const sendPushToUsers = vi.hoisted(() => vi.fn(async () => 1));
vi.mock("@/lib/push", () => ({ sendPushToUsers }));

// `after` needs a request to run after; here a test runs what it was handed itself.
const deferred = vi.hoisted(() => [] as (() => unknown)[]);
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (task: () => unknown) => void deferred.push(task),
}));

import { prisma } from "@/lib/prisma";
import { fileSharedRecipe, removeSharedRecipe, shareRecipes } from "@/app/actions/recipe-sharing";
import {
  addRecipesToCategories,
  deleteRecipe,
  deleteRecipes,
  editCookStep,
  rateRecipe,
  resetRecipeRatings,
  updateRecipe,
} from "@/app/actions/recipes";
import { addMealPlanIngredients, addRecipeIngredients, addRecipesIngredients } from "@/app/actions/lists";
import { planMeal } from "@/app/actions/meals";
import { pantryCookCandidates } from "@/app/actions/pantry";
import { deleteHome } from "@/app/actions/admin";
import { GET as servePhoto } from "@/app/api/photos/[id]/route";
import { ringTimer } from "@/lib/cook-timer-push";
import { RECIPES } from "@/lib/copy/recipes";
import { PLAN_FIELD } from "@/lib/meals";
import { ratingSummaries } from "@/lib/rating-summaries";
import { refreshTonightsDinner } from "@/lib/recipe-suggestion";
import { endShares, readableRecipe, recipeReach, shareTargets } from "@/lib/recipe-sharing";
import { mealWeekStartInZone, todayInZone } from "@/lib/time";
import { getCurrentUser } from "@/lib/auth";
import {
  createHome,
  createHomeWithMembers,
  createList,
  createPhoto,
  createRecipe,
  createRecipeCategory,
  createUser,
  formData,
  joinHome,
  signIn,
  submit,
} from "../helpers/factories";
import { expectDenied, expectRedirect } from "../helpers/expect";

/** `ours` owns the recipe; `theirs` is the home it is shared with, with nobody in common. */
let ours: Awaited<ReturnType<typeof createHomeWithMembers>>;
let theirs: Awaited<ReturnType<typeof createHomeWithMembers>>;
let recipe: Awaited<ReturnType<typeof createRecipe>>;

beforeEach(async () => {
  sendPushToUsers.mockClear();
  deferred.length = 0;
  ours = await createHomeWithMembers();
  theirs = await createHomeWithMembers();
  recipe = await createRecipe({ homeId: ours.home.id, createdById: ours.member.id, title: "Lasagne" });
});

const share = (recipeId = recipe.id, homeId = theirs.home.id) =>
  prisma.recipeShare.create({ data: { recipeId, homeId } });

const shares = async () =>
  (await prisma.recipeShare.findMany()).map((row) => `${row.recipeId}|${row.homeId}`).sort();

const titlesIn = async (homeId: string) =>
  (await recipeReach(homeId).findMany({ orderBy: { title: "asc" } })).map((found) => found.title);

describe("telling the homes a recipe was shared with", () => {
  const pushes = async () => {
    await Promise.all(deferred.splice(0).map((task) => task()));
    const calls = sendPushToUsers.mock.calls as unknown as [string[], { title: string; body: string; url: string }][];
    return calls.map(([to, payload]) => ({ to: [...to].sort(), ...payload }));
  };
  const everybody = (home: typeof theirs) => [home.admin.id, home.member.id].sort();

  it("tells everybody there, in that home's language, where to find it", async () => {
    await prisma.home.update({ where: { id: theirs.home.id }, data: { language: "DA" } });
    await signIn(ours.member);
    await submit(shareRecipes, { recipeIds: [recipe.id], shareHomes: [theirs.home.id] });

    expect(sendPushToUsers).not.toHaveBeenCalled();
    expect(await pushes()).toEqual([
      {
        to: everybody(theirs),
        title: `${ours.home.name} har delt 1 opskrift med jer`,
        body: "Lasagne",
        url: `/recipes/${recipe.id}?home=${theirs.home.id}`,
      },
    ]);
  });

  it("says several in one notification, and only what is new to that home", async () => {
    const soup = await createRecipe({ homeId: ours.home.id, createdById: ours.member.id, title: "Soup" });
    const third = await createHomeWithMembers();
    await share();
    await signIn(ours.member);
    await submit(shareRecipes, { recipeIds: [recipe.id, soup.id], shareHomes: [theirs.home.id, third.home.id] });

    const sent = await pushes();
    expect(sent.find((push) => push.to.includes(theirs.member.id))).toMatchObject({ body: "Soup" });
    expect(sent.find((push) => push.to.includes(third.member.id))).toMatchObject({
      title: `${ours.home.name} shared 2 recipes with you`,
      body: "Lasagne and Soup",
      url: `/recipes?home=${third.home.id}`,
    });

    // Saved again with nothing new, nobody hears a thing.
    sendPushToUsers.mockClear();
    await submit(shareRecipes, { recipeIds: [recipe.id, soup.id], shareHomes: [theirs.home.id, third.home.id] });
    expect(await pushes()).toEqual([]);
  });

  it("still shares, but stops telling a home, when the same person does it over and over", async () => {
    const third = await createHomeWithMembers();
    await signIn(ours.member);
    for (let i = 0; i < 5; i++) {
      await submit(shareRecipes, { recipeIds: [recipe.id], shareHomes: [theirs.home.id] });
      await endShares([recipe.id], theirs.home.id);
    }
    expect(await pushes()).toHaveLength(3);

    sendPushToUsers.mockClear();
    await submit(shareRecipes, { recipeIds: [recipe.id], shareHomes: [theirs.home.id, third.home.id] });
    expect(await shares()).toHaveLength(2);
    expect((await pushes()).map((push) => push.to)).toEqual([everybody(third)]);
  });

  it("does not tell whoever shared it, nor a home with its recipes switched off", async () => {
    const quiet = await createHomeWithMembers();
    await prisma.home.update({ where: { id: quiet.home.id }, data: { hiddenModules: ["food"] } });
    await joinHome({ userId: ours.member.id, homeId: theirs.home.id });
    await signIn(ours.member);
    await submit(shareRecipes, { recipeIds: [recipe.id], shareHomes: [theirs.home.id, quiet.home.id] });
    expect((await pushes()).map((push) => push.to)).toEqual([everybody(theirs)]);
  });

  it("shares all the same when nobody can be reached", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    sendPushToUsers.mockRejectedValueOnce(new Error("push service down"));
    await signIn(ours.member);
    await submit(shareRecipes, { recipeIds: [recipe.id], shareHomes: [theirs.home.id] });
    await pushes();
    expect(log).toHaveBeenCalledWith(expect.stringContaining("recipe_share_push_failed"));
    expect(await shares()).toHaveLength(1);
    log.mockRestore();
  });
});

describe("shareRecipes", () => {
  it("shows many recipes in many homes, once each, from any member", async () => {
    const soup = await createRecipe({ homeId: ours.home.id, createdById: ours.member.id, title: "Soup" });
    const third = await createHome();
    await share();
    await signIn(ours.member);

    const result = await submit(shareRecipes, {
      recipeIds: [recipe.id, soup.id],
      shareHomes: [theirs.home.id, third.id],
    });

    expect(result).toEqual({ ok: true, note: RECIPES.shareSaved.EN });
    expect(await titlesIn(theirs.home.id)).toEqual(["Lasagne", "Soup"]);
    expect(await titlesIn(third.id)).toEqual(["Lasagne", "Soup"]);
    // Nothing was copied: there is still one of each.
    expect(await prisma.recipe.count()).toBe(2);
  });

  it("stops sharing with a home unticked, and leaves one never ticked alone", async () => {
    const third = await createHome();
    await share();
    await share(recipe.id, third.id);
    await signIn(ours.member);

    await submit(shareRecipes, { recipeIds: [recipe.id], sharedBefore: [theirs.home.id] });

    expect(await shares()).toEqual([`${recipe.id}|${third.id}`]);
  });

  it("refuses another home's recipe, one shared with this home included", async () => {
    await share();
    const third = await createHome();
    await signIn(theirs.admin);

    const result = await submit(shareRecipes, { recipeIds: [recipe.id], shareHomes: [third.id] });

    expect(result).toEqual({ ok: false, error: RECIPES.bulkRecipesGone.EN });
    expect(await shares()).toHaveLength(1);
  });

  it("refuses no recipes, no homes, a home that is not there, and the recipe's own", async () => {
    await signIn(ours.member);
    const press = (fields: Record<string, string[]>) => submit(shareRecipes, fields);

    expect(await press({ shareHomes: [theirs.home.id] })).toMatchObject({ ok: false });
    expect(await press({ recipeIds: [recipe.id] })).toEqual({ ok: false, error: RECIPES.shareChooseHome.EN });
    expect(await press({ recipeIds: [recipe.id], shareHomes: ["nope"] })).toEqual({
      ok: false,
      error: RECIPES.shareHomeGone.EN,
    });
    expect(await press({ recipeIds: [recipe.id], shareHomes: [ours.home.id] })).toMatchObject({ ok: false });
    expect(await shares()).toEqual([]);
  });

  it("offers every other home, the person's own first", async () => {
    const zebra = await createHome({ name: "Zebra" });
    await joinHome({ userId: ours.member.id, homeId: zebra.id });
    await signIn(ours.member);

    const offered = await shareTargets((await getCurrentUser())!, ours.home.id);
    expect(offered.map((home) => home.id)).toEqual([zebra.id, theirs.home.id]);
  });
});

describe("a recipe shared with a home", () => {
  beforeEach(async () => {
    await share();
  });

  it("follows an edit made where it lives, and keeps the headings the other home chose", async () => {
    const own = await createRecipeCategory({ homeId: ours.home.id });
    const their = await createRecipeCategory({ homeId: theirs.home.id });
    await signIn(theirs.member);
    expect(await submit(fileSharedRecipe, { recipeId: recipe.id, categoryIds: [their.id] })).toMatchObject({ ok: true });

    await signIn(ours.member);
    await submit(updateRecipe, {
      recipeId: recipe.id,
      title: "Best lasagne",
      categoryIds: [own.id],
      ingredients: "",
      instructions: "",
      stay: "1",
    });

    expect(await titlesIn(theirs.home.id)).toEqual(["Best lasagne"]);
    const links = await prisma.recipeCategoryLink.findMany({ where: { recipeId: recipe.id } });
    expect(links.map((link) => link.categoryId).sort()).toEqual([own.id, their.id].sort());
  });

  it("cannot be changed or deleted by the home it is shared with", async () => {
    await signIn(theirs.admin);
    await expectDenied(() => submit(updateRecipe, { recipeId: recipe.id, title: "Mine" }));
    await expectDenied(() => submit(editCookStep, { recipeId: recipe.id, stepText: "x", step: "0" }));
    await expectDenied(() => deleteRecipe(formData({ recipeId: recipe.id })));
    await expectDenied(() => resetRecipeRatings(formData({ recipeId: recipe.id })));
    await expect(recipeReach(theirs.home.id).delete({ where: { id: recipe.id } })).rejects.toThrow("only reads");
    expect((await prisma.recipe.findUniqueOrThrow({ where: { id: recipe.id } })).title).toBe("Lasagne");
  });

  it("is filed only under the home's own headings, by either way in", async () => {
    const own = await createRecipeCategory({ homeId: ours.home.id });
    const their = await createRecipeCategory({ homeId: theirs.home.id });
    await signIn(theirs.member);

    expect(await submit(fileSharedRecipe, { recipeId: recipe.id, categoryIds: [own.id] })).toMatchObject({ ok: false });
    expect(await submit(addRecipesToCategories, { recipeIds: [recipe.id], categoryIds: [their.id] })).toMatchObject({
      ok: true,
    });
    const filed = () => prisma.recipeCategoryLink.count({ where: { recipeId: recipe.id, category: { homeId: theirs.home.id } } });
    expect(await filed()).toBe(1);
    // None ticked takes this home's off, and not the ones it has at home.
    expect(await submit(fileSharedRecipe, { recipeId: recipe.id })).toMatchObject({ ok: true });
    expect(await filed()).toBe(0);
    expect(await prisma.recipeCategoryLink.count({ where: { recipeId: recipe.id } })).toBe(1);

    // A recipe nobody shared is not this home's to file.
    await signIn(ours.member);
    expect(await submit(fileSharedRecipe, { recipeId: recipe.id })).toMatchObject({ ok: false });
  });

  it("is rated by everybody together", async () => {
    await signIn(ours.member);
    await rateRecipe(formData({ recipeId: recipe.id, hearts: "5" }));
    await signIn(theirs.member);
    await rateRecipe(formData({ recipeId: recipe.id, hearts: "2" }));

    const together = { average: 3.5, count: 2 };
    expect((await ratingSummaries(ours.home.id)).get(recipe.id)).toEqual(together);
    expect((await ratingSummaries(theirs.home.id)).get(recipe.id)).toEqual(together);
  });

  it("is planned, shopped for and cooked from like the home's own", async () => {
    await signIn(theirs.member);
    const list = await createList({ homeId: theirs.home.id, createdById: theirs.member.id });
    const items = () => prisma.listItem.count({ where: { listId: list.id, sources: { some: { recipeId: recipe.id } } } });

    expect(await submit(planMeal, { date: todayInZone(), [PLAN_FIELD]: recipe.id })).toMatchObject({ ok: true });
    const week = mealWeekStartInZone(new Date());
    expect(await addMealPlanIngredients(formData({ listId: list.id, week }))).toMatchObject({ ok: true });
    expect(await items()).toBe(2);
    expect(await addRecipeIngredients(formData({ listId: list.id, recipeId: recipe.id }))).toMatchObject({ ok: true });
    expect(await addRecipesIngredients(formData({ listId: list.id, recipeIds: recipe.id }))).toMatchObject({ ok: true });
    expect((await pantryCookCandidates()).candidates.map((candidate) => candidate.id)).toEqual([recipe.id]);
  });

  it("is suggested for dinner by the asking home's headings, not the other's", async () => {
    const babyFood = await createRecipeCategory({ homeId: ours.home.id, excludeFromSuggestion: true });
    await prisma.recipeCategoryLink.deleteMany({ where: { recipeId: recipe.id } });
    await prisma.recipeCategoryLink.create({ data: { recipeId: recipe.id, categoryId: babyFood.id } });

    expect(await refreshTonightsDinner(ours.home.id)).toBeNull();
    expect(await refreshTonightsDinner(theirs.home.id)).toBe(recipe.id);
  });

  it("shows its picture there, and nowhere else", async () => {
    const photo = await createPhoto({ homeId: ours.home.id });
    await prisma.recipe.update({ where: { id: recipe.id }, data: { photoId: photo.id } });
    const status = async () =>
      (await servePhoto(new Request("http://localhost/x"), { params: Promise.resolve({ id: photo.id }) })).status;

    await signIn(theirs.member);
    expect(await status()).toBe(200);
    await signIn(await createUser({ homeId: (await createHome()).id }));
    expect(await status()).toBe(404);
  });

  it("rings its timers for the home it is shared with", async () => {
    const timer = { userId: theirs.member.id, recipeId: recipe.id, step: 0, times: 1, endsAt: 1000 };
    expect(await ringTimer(timer, 1000)).toBe(1);
    const stranger = await createUser({ homeId: (await createHome()).id });
    expect(await ringTimer({ ...timer, userId: stranger.id }, 1000)).toBe(0);
  });

  it("is unknown to a home it is not shared with", async () => {
    const stranger = await createUser({ homeId: (await createHome()).id });
    await signIn(stranger);
    expect(await titlesIn(stranger.activeHomeId!)).toEqual([]);
    await expect(readableRecipe((await getCurrentUser())!, recipe.id)).rejects.toThrow("Not allowed");
    await expectDenied(() => rateRecipe(formData({ recipeId: recipe.id, hearts: "1" })));
    expect(await submit(planMeal, { date: todayInZone(), [PLAN_FIELD]: recipe.id })).toMatchObject({ ok: false });
  });

  it("goes from both when its own home deletes it", async () => {
    await signIn(ours.member);
    await expectRedirect(() => deleteRecipe(formData({ recipeId: recipe.id })), "/recipes");
    expect(await titlesIn(theirs.home.id)).toEqual([]);
  });
});

describe("Remove", () => {
  /** The other home has filed it, planned it, and put it on a list. */
  beforeEach(async () => {
    await share();
    const category = await createRecipeCategory({ homeId: theirs.home.id });
    await prisma.recipeCategoryLink.create({ data: { recipeId: recipe.id, categoryId: category.id } });
    for (const { home, member } of [ours, theirs]) {
      await prisma.mealPlan.create({ data: { homeId: home.id, date: todayInZone(), recipeId: recipe.id } });
      const list = await createList({ homeId: home.id, createdById: member.id });
      await prisma.listItem.create({
        data: { listId: list.id, text: "Flour", sources: { create: { recipeId: recipe.id } } },
      });
    }
    await prisma.recipeRating.create({ data: { recipeId: recipe.id, userId: theirs.member.id, hearts: 4 } });
  });

  const left = async () => ({
    shares: await prisma.recipeShare.count(),
    links: await prisma.recipeCategoryLink.count(),
    plans: (await prisma.mealPlan.findMany()).map((plan) => plan.homeId),
    sources: await prisma.listItemSource.count(),
    ratings: await prisma.recipeRating.count(),
    items: await prisma.listItem.count(),
  });

  it("takes it out of the home, and leaves it whole where it lives", async () => {
    await signIn(theirs.member);
    await expectRedirect(() => removeSharedRecipe(formData({ recipeId: recipe.id })), "/recipes");

    expect(await titlesIn(theirs.home.id)).toEqual([]);
    expect(await titlesIn(ours.home.id)).toEqual(["Lasagne"]);
    // The shopping already on the list stays; only the note of what asked for it goes.
    expect(await left()).toEqual({ shares: 0, links: 1, plans: [ours.home.id], sources: 1, ratings: 1, items: 2 });
  });

  it("never touches a home's own recipe", async () => {
    const before = await left();
    expect(await endShares([recipe.id], ours.home.id)).toBe(0);
    expect(await left()).toEqual(before);
  });

  it("is what deleting many does to the shared ones among them", async () => {
    const mine = await createRecipe({ homeId: theirs.home.id, createdById: theirs.member.id, title: "Soup" });
    await signIn(theirs.member);

    await deleteRecipes(formData({ recipeIds: [recipe.id, mine.id] }));

    expect(await titlesIn(theirs.home.id)).toEqual([]);
    expect(await titlesIn(ours.home.id)).toEqual(["Lasagne"]);
  });

  it("does not stand in the way of deleting the whole home", async () => {
    await signIn(await createUser({ role: "SUPER_ADMIN" }));
    await deleteHome(formData({ homeId: theirs.home.id }));

    expect(await prisma.home.count({ where: { id: theirs.home.id } })).toBe(0);
    expect(await titlesIn(ours.home.id)).toEqual(["Lasagne"]);
  });
});
