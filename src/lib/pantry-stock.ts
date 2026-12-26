import { homeDb } from "./home-db";
import type { PantryStock } from "./pantry";
import { modulesOn } from "./modules";
import { prisma } from "./prisma";

/** Whether a home keeps a pantry. Switched off it answers for nothing: a line left off the
 *  shop by a cupboard nobody can see would simply have gone missing. */
async function keepsPantry(homeId: string): Promise<boolean> {
  const home = await prisma.home.findUnique({ where: { id: homeId }, select: { hiddenModules: true } });
  return modulesOn(home?.hiddenModules).includes("pantry");
}

/**
 * Everything the home says it has in, as keys.
 *
 * Only entries with more than zero: an entry at zero is something the household has
 * run out of, and the whole point of saying so is that it goes back on the list.
 *
 * Kept apart from the rest of `src/lib/pantry.ts`, which a client component reads for
 * its matching rules and its field names — `homeDb` reaches Prisma, and nothing runtime
 * from that may reach a client component the way `stripStocked` and `pantryNote` do.
 */
export async function stockedKeys(homeId: string): Promise<Set<string>> {
  if (!(await keepsPantry(homeId))) return new Set();
  const stocked = await homeDb(homeId).pantryItem.findMany({
    where: { quantity: { gt: 0 } },
    select: { key: true },
  });
  return new Set(stocked.map((item) => item.key));
}

/**
 * Everything the home keeps, run out or not, with how much and how it is kept — what
 * `planPantry` spends from when recipes go on a list. `ids` is how its draws are written
 * back.
 */
export async function pantryStock(homeId: string): Promise<{ stock: PantryStock; ids: Map<string, string> }> {
  if (!(await keepsPantry(homeId))) return { stock: new Map(), ids: new Map() };
  const entries = await homeDb(homeId).pantryItem.findMany({
    select: { id: true, key: true, quantity: true, measure: true },
  });
  return {
    stock: new Map(entries.map((entry) => [entry.key, { quantity: entry.quantity, measure: entry.measure }])),
    ids: new Map(entries.map((entry) => [entry.key, entry.id])),
  };
}
