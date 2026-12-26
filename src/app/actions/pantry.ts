"use server";

import { revalidatePath } from "next/cache";
import { announceListsChanged } from "@/lib/realtime";
import { z } from "zod";
import { Prisma, type HomeLanguage, type PantryCategory } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireHomeUser } from "@/lib/auth";
import { homeDb } from "@/lib/home-db";
import { recipeReach } from "@/lib/recipe-sharing";
import { homeScoped } from "@/lib/scoped";
import { readForm, requiredText } from "@/lib/form";
import { addItem } from "@/lib/list-writes";
import { MIN_AMOUNT } from "@/lib/amount";
import {
  alreadyOnListNote,
  clampPantryQuantity,
  readExpiryDate,
  isPantryCategory,
  isPantryMeasure,
  heldAs,
  pantryKey,
} from "@/lib/pantry";
import { lookupGood } from "@/lib/pantry-goods";
import { MAX_GOODS_PER_SORT, sortPantryGoods } from "@/lib/pantry-sort";
import { checkRateLimit, recordFailedAttempt } from "@/lib/rate-limit";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { sayIn, type Say } from "@/lib/copy/say";
import { PANTRY } from "@/lib/copy/pantry";
import { cookLines, type CookCandidate } from "@/lib/pantry-cook";
import { stockedKeys } from "@/lib/pantry-stock";
import { staplesOf } from "@/lib/meal-suggestions";
import { discardPhoto, discardReplaced, readPhotoChoice } from "@/lib/photos";

/**
 * The household's basic goods: adding one, renaming it, saying it has run out, and
 * dropping it.
 *
 * Not administration, and deliberately not behind the admin check the recipe-category
 * actions make. Which household runs out of rice on a Tuesday is not a question about
 * who runs the household — it is the same everyday business as ticking something off a
 * shopping list, and an app that asked an admin to come and untick the rice would be an
 * app whose pantry is out of date by Thursday. The home is taken from the session and
 * every query goes through `homeDb`, so what these reach is the home on screen and
 * nothing else.
 */

/** A function of `say` for the same reason `editHomeSchema` in `admin.ts` is. */
function pantrySchema(say: Say) {
  return z.object({ name: requiredText(say(PANTRY.nameRequired)) });
}

/** The entry being acted on, found through the caller's own home or not at all. */
async function itemInScope(id: string) {
  const user = await requireHomeUser();
  return homeDb(user.homeId).pantryItem.findUnique({ where: { id } });
}

/**
 * Which shelf a submitted chip means, as the two columns that hold it — a built-in
 * shelf's name or one of this home's own shelves' ids, never both (see `shelfOf`).
 * Another home's id, or anything else, is not a shelf: null, and the caller decides
 * what "not chosen" means for it.
 */
async function readShelfChoice(raw: string, homeId: string) {
  if (!raw) return null;
  if (isPantryCategory(raw)) return { category: raw, shelfId: null };
  const own = await homeDb(homeId).pantryShelf.findUnique({ where: { id: raw }, select: { id: true } });
  return own ? { category: null, shelfId: own.id } : null;
}

/** The list a restock run writes to, checked the same way every other action checks one. */
// eslint-disable-next-line no-restricted-syntax -- found by id across every home the caller belongs to (not only the one on screen); homeScoped then asserts access
const listInScope = homeScoped("List", (id) => prisma.list.findUnique({ where: { id } }));

/**
 * What the pantry page and the meal planner both read.
 *
 * `/meals` is on this list because an in-stock basic good is left out of the ranking
 * behind its suggestions, the same as a staple — see `weekSuggestions`. The shopping
 * lists are not: nothing already on one changes when the cupboard does, and the pantry
 * is read afresh by the press that adds a recipe.
 */
function refreshPantryViews() {
  revalidatePath("/pantry");
  revalidatePath("/meals");
}

/** Postgres refusing the (homeId, key) unique index, said in words a person can act on. */
function duplicate(error: unknown, name: string, say: Say) {
  const clash = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
  if (!clash) throw error;
  return fail(say(PANTRY.duplicate, { name }));
}

/**
 * Reads the name, and the key the shopping list will match it by.
 *
 * A name with no key left in it is refused rather than stored: `pantryKey` strips a
 * leading amount and unit, so "2 dl" normalises to nothing at all, and an entry with an
 * empty key would sit on the page looking like a basic good while matching no ingredient
 * line ever written. Worse, it would match the *next* such entry as a duplicate.
 */
function readPantryName(formData: FormData, language: HomeLanguage) {
  const say = sayIn(language);
  const form = readForm(pantrySchema(say), formData, language);
  if (!form.ok) return form;

  const key = pantryKey(form.fields.name);
  if (!key) return { ok: false, error: say(PANTRY.noKeyLeft) } as const;

  return { ok: true, fields: { name: form.fields.name, key } } as const;
}

/**
 * Keeps something in. The shelf is the one the form chose, and where it chose "choose for
 * me" (the field left empty) it is whatever `lookupGood` knows — the same lookup the add
 * box used to preview it, so the page and the save cannot disagree about where salt goes.
 * A name the list has never heard of is stored with no shelf at all, under "Not sorted
 * yet", and the add box asks `sortPantry` for it afterwards: the add itself never waits on
 * a model.
 *
 * How it is kept is what the sheet sent, and a form that does not say is the known
 * good's usual way (salt is endless, rice is counted) or counted for anything else.
 */
export async function createPantryItem(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireHomeUser();

  const form = readPantryName(formData, user.homeLanguage);
  if (!form.ok) return fail(form.error);

  const known = lookupGood(form.fields.name);
  const shelf = (await readShelfChoice(String(formData.get("category") ?? ""), user.homeId)) ?? {
    category: known?.category ?? null,
    shelfId: null,
  };
  // The sheet always sends a way of keeping it; a form that does not mention one gets
  // the list's. A quantity not mentioned is one, as it always was.
  const sentMeasure = String(formData.get("measure") ?? "");
  const measure = isPantryMeasure(sentMeasure) ? sentMeasure : (known?.measure ?? "PIECES");
  const rawQuantity = formData.get("quantity");
  const quantity = heldAs(
    measure,
    rawQuantity === null || String(rawQuantity).trim() === "" ? 1 : clampPantryQuantity(rawQuantity),
  );

  try {
    // homeDb stamps the home on a create, but its types still ask for the column, so it
    // is spelled out as well.
    await homeDb(user.homeId).pantryItem.create({
      data: {
        homeId: user.homeId,
        name: form.fields.name,
        key: form.fields.key,
        ...shelf,
        measure,
        quantity,
      },
    });
  } catch (error) {
    return duplicate(error, form.fields.name, sayIn(user.homeLanguage));
  }

  refreshPantryViews();
  return ok();
}

/**
 * Renames an entry — the only thing there is to edit about one, since the other half of
 * what it says is the switch beside it.
 *
 * The key is rewritten from the new name on the way past, never left as it was: an entry
 * renamed from "Salt" to "Sukker" that went on matching salt would be the one failure
 * this whole arrangement is arranged to avoid, and it would be invisible from the page.
 *
 * Like `addRecipeIngredients` it takes the form data alone: it is not submitted by a
 * form but committed by pressing away from the name on the row, so there is no previous
 * state for React to hand it. It still reports — a name the household already keeps
 * something under is refused, and the row has to be able to say why it went back to
 * what it said.
 */
export async function renamePantryItem(formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);

  const item = await itemInScope(String(formData.get("pantryItemId")));
  if (!item) return fail(say(PANTRY.noItemAnyMore));

  const form = readPantryName(formData, user.homeLanguage);
  if (!form.ok) return fail(form.error);

  try {
    await homeDb(item.homeId).pantryItem.update({
      where: { id: item.id },
      data: { name: form.fields.name, key: form.fields.key },
    });
  } catch (error) {
    return duplicate(error, form.fields.name, say);
  }

  refreshPantryViews();
  return ok();
}

/**
 * Says how much of it the household has, which is the whole of what an entry does.
 * Zero is "run out", and anything past that is "in" — the same bit the switch this
 * replaced carried, now a number.
 *
 * Given the quantity to land in rather than "one more/one less", for the reason every
 * queued offline op is: the press that sets it is optimistic, so the same press
 * arriving twice — a double tap, a retry — must leave the cupboard saying what the
 * thumb meant, not applied again on top of itself. Acts on one id and reports nothing;
 * there is nothing to refuse.
 *
 * It writes the quantity and nothing else — held to the entry's own way of keeping it,
 * so an endless entry is only ever 1 or 0. How it is kept lives in the sheet behind the
 * three dots (`editPantryItem`), and a control that also sent the way it was drawn with
 * would put back whatever that sheet had just changed.
 */
export async function setPantryQuantity(formData: FormData) {
  const item = await itemInScope(String(formData.get("pantryItemId")));
  if (!item) return;

  await homeDb(item.homeId).pantryItem.update({
    where: { id: item.id },
    data: { quantity: heldAs(item.measure, clampPantryQuantity(formData.get("quantity"))) },
  });

  refreshPantryViews();
}

/**
 * The sheet behind the three dots: which shelf an entry sits on and whether it is counted
 * or endless — the two things about an entry that are set once and then left alone, which is why
 * they left the row and gave its name the room.
 *
 * Both are held to what this app offers; a way of keeping it that does not arrive leaves it
 * as it was. Turning a counted entry endless keeps "have it" if it had any. A shelf is always sent by the sheet (it opens on the current one, or on
 * nothing for an unsorted entry); one that does not arrive leaves the entry where it was,
 * since "not sorted yet" is not something a person chooses.
 */
export async function editPantryItem(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);

  const item = await itemInScope(String(formData.get("pantryItemId")));
  if (!item) return fail(say(PANTRY.noItemAnyMore));

  const sentMeasure = String(formData.get("measure") ?? "");
  const measure = isPantryMeasure(sentMeasure) ? sentMeasure : item.measure;
  const shelf = await readShelfChoice(String(formData.get("category") ?? ""), user.homeId);
  // Blank is "no date", which is how one is taken off again.
  const expiresOn = readExpiryDate(formData.get("expiresOn"));
  if (expiresOn === false) return fail(say(PANTRY.expiryInvalid));

  // Not mentioned is left alone, empty takes it off — `readPhotoChoice`'s two answers.
  const photo = await readPhotoChoice(formData, user.homeId, user.homeLanguage);
  if (!photo.ok) return fail(photo.error);

  await homeDb(item.homeId).pantryItem.update({
    where: { id: item.id },
    data: {
      measure,
      quantity: heldAs(measure, item.quantity),
      ...(formData.has("expiresOn") ? { expiresOn } : {}),
      // Both columns together, so moving to a shelf of the household's own clears the
      // built-in one and back: an entry is on one shelf.
      ...(shelf ?? {}),
      ...(photo.photoId !== undefined ? { photoId: photo.photoId } : {}),
    },
  });
  await discardReplaced(user.homeId, item.photoId, photo.photoId);

  refreshPantryViews();
  return ok();
}

/**
 * Files every entry still waiting under "Not sorted yet".
 *
 * `lookupGood` first, which is free and instant — an entry kept since before shelves
 * existed is usually salt or rice — and only what that list has never heard of goes to
 * the model, in one call (`sortPantryGoods`). Pressed from the heading's button, and also
 * sent by the add box, without waiting, straight after it adds a name the list did not
 * know; nothing is watching it either way, so it answers in words only for the button.
 *
 * The write only ever fills a shelf that is still empty (`category` and `shelfId` both
 * null in the `where`), so somebody filing an entry by hand while the model was thinking
 * is not overruled by it. It files onto the built-in shelves only: a shelf the household
 * made is theirs to fill, and the model has no way of knowing what "The garage" holds.
 *
 * A paid call, so it is counted per person on top of the home's monthly limit — as
 * `"prepare"` is for the recipe save — and the count is spent only where there was
 * anything left for the model to read.
 */
export async function sortPantry(): Promise<ActionResult> {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const db = homeDb(user.homeId);

  const unsorted = await db.pantryItem.findMany({
    where: { category: null, shelfId: null },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true },
  });
  if (unsorted.length === 0) return ok();

  const byShelf = new Map<PantryCategory, string[]>();
  const file = (category: PantryCategory, id: string) =>
    byShelf.set(category, [...(byShelf.get(category) ?? []), id]);

  const unknown: typeof unsorted = [];
  for (const item of unsorted) {
    const known = lookupGood(item.name);
    if (known) file(known.category, item.id);
    else unknown.push(item);
  }

  let outcome: ActionResult = ok();
  if (unknown.length > 0) {
    const limit = await checkRateLimit("pantry-sort", user.id);
    if (!limit.allowed) {
      outcome = fail(say(PANTRY.sortTooSoon, { minutes: limit.retryAfterMinutes }));
    } else {
      await recordFailedAttempt("pantry-sort", user.id);
      const asked = unknown.slice(0, MAX_GOODS_PER_SORT);
      const sorted = await sortPantryGoods(
        asked.map((item) => item.name),
        user.homeId,
      );
      if (sorted.ok) {
        for (const [index, category] of sorted.categories) file(category, asked[index]!.id);
      } else {
        outcome = fail(say(sorted.reason === "over-limit" ? PANTRY.sortOverLimit : PANTRY.sortUnavailable));
      }
    }
  }

  for (const [category, ids] of byShelf) {
    await db.pantryItem.updateMany({
      where: { id: { in: ids }, category: null, shelfId: null },
      data: { category },
    });
  }

  if (byShelf.size > 0) refreshPantryViews();
  return outcome;
}

/**
 * Drops an entry entirely, which is a different thing from having run out: this is the
 * household saying it has stopped treating it as something always in the cupboard. Its
 * lines go back to being ordinary shopping.
 */
export async function deletePantryItem(formData: FormData) {
  const item = await itemInScope(String(formData.get("pantryItemId")));
  if (!item) return;

  await homeDb(item.homeId).pantryItem.delete({ where: { id: item.id } });
  await discardPhoto(item.homeId, item.photoId);
  refreshPantryViews();
}

/**
 * Puts everything the household has run out of onto one of its lists.
 *
 * The pantry already knows what is missing — that is what the switches are — so asking
 * somebody to type those five lines into the shopping list is asking them to say it
 * twice. This is the press that says it once: the button is where the answer already
 * lives.
 *
 * **Nothing is switched back on.** What has run out has run out until somebody has been
 * to the shop, and a list is a plan rather than a receipt — flipping the cupboard here
 * would have the pantry telling the next recipe that the rice is in because somebody
 * wrote rice down.
 *
 * Each line goes through `addItem`, the same write the add box and the offline queue
 * use, so "already there" means here exactly what it means everywhere else: a ticked row
 * comes back at one, and an open row is left exactly as it is — being out of rice is not
 * a reason to buy two. Row by row rather than in one transaction, unlike a recipe's
 * ingredients: every line here is independent and the run is idempotent, so a press that
 * failed halfway is finished by pressing again, which is a better answer than one that
 * undoes the rows it managed.
 */
export async function addPantryToList(formData: FormData): Promise<ActionResult> {
  const user = await requireHomeUser();
  const list = await listInScope(String(formData.get("listId")));

  const say = sayIn(user.homeLanguage);

  const missing = await homeDb(user.homeId).pantryItem.findMany({
    where: { quantity: 0 },
    orderBy: { name: "asc" },
  });
  if (missing.length === 0) return fail(say(PANTRY.nothingRunOut));

  const already: string[] = [];
  let added = 0;

  for (const item of missing) {
    const outcome = await addItem(list.id, item.name, MIN_AMOUNT);
    if (outcome.ok) added += 1;
    else already.push(outcome.clash);
  }

  if (added === 0) return fail(say(PANTRY.allAlreadyOnList));

  // The three views a list is read in, refreshed together — the same three
  // `refreshListViews` covers in the list actions, which cannot be shared from a module
  // whose every export has to be a server action.
  revalidatePath(`/lists/${list.id}`);
  revalidatePath("/lists");
  revalidatePath("/dashboard");
  announceListsChanged(list.homeId, [list.id]);

  return ok(alreadyOnListNote(already, user.homeLanguage));
}

/**
 * What "What can we cook?" ranks: every recipe in the home, reduced to the lines it asks
 * the kitchen for, and what the pantry says is in.
 *
 * Fetched when the sheet opens rather than with the page — the pantry is visited far more
 * often than it is asked for dinner — and ranked in the browser, so the extra things a
 * cook types in re-rank at once without asking again. Read, not written: nothing here
 * touches the pantry, and nothing the cook types in is kept.
 */
export async function pantryCookCandidates(): Promise<{
  candidates: CookCandidate[];
  stocked: string[];
}> {
  const user = await requireHomeUser();
  const [recipes, stocked] = await Promise.all([
    recipeReach(user.homeId).findMany({
      select: { id: true, title: true, photoId: true, ingredients: true },
    }),
    stockedKeys(user.homeId),
  ]);
  const staples = staplesOf(recipes);
  return {
    candidates: recipes.map((recipe) => ({
      id: recipe.id,
      title: recipe.title,
      photoId: recipe.photoId,
      lines: cookLines(recipe.ingredients, staples),
    })),
    stocked: [...stocked],
  };
}
