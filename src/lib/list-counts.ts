import { homeDb } from "./home-db";

/**
 * How many items are still open on each of a home's lists.
 *
 * The pages that draw a list card want two numbers — how much is left, and how much
 * there is — and a card says both: "3 open" beside a bar that is three-fifths short.
 * They used to be got by fetching every open item's id and reading `.length` off the
 * array, which is a row per item pulled across the wire to produce one integer. A home
 * with a dozen lists averaging fifty open items fetched six hundred rows to draw twelve
 * numbers.
 *
 * Postgres will count them, so it counts them. What it will *not* do is count them two
 * ways at once: `_count.select` is keyed by the relation's own name, so `items` can
 * carry a total or a filter and not both — written together the second key simply
 * overwrites the first, and the query comes back with the filtered number wearing the
 * total's name. That is a quiet wrong answer rather than an error, which is why the two
 * counts are two queries here and why this comment exists.
 *
 * The other half stays where it was: the list query the page already makes keeps its
 * plain `_count`, which is the total. This adds the open half beside it, for the whole
 * home in one go, because both callers draw a subset chosen after the counting — the
 * dashboard takes the four most used, and asking per card would be
 * the round trip per list this exists to remove.
 */
export async function openItemCounts(homeId: string): Promise<Map<string, number>> {
  const lists = await homeDb(homeId).list.findMany({
    select: { id: true, _count: { select: { items: { where: { done: false } } } } },
  });

  return new Map(lists.map((list) => [list.id, list._count.items]));
}

/** How far back a touched row counts towards a list being "used". */
export const LIST_USE_DAYS = 30;

/**
 * How many of each list's rows were touched — added, ticked, unticked, renamed — in the
 * last `LIST_USE_DAYS`, which is how much the household is using it. Counted rather than
 * stored, like the open counts above: `ListItem.updatedAt` is already the answer.
 */
export async function recentListUse(homeId: string, now: Date): Promise<Map<string, number>> {
  const since = new Date(now.getTime() - LIST_USE_DAYS * 24 * 60 * 60 * 1000);
  const lists = await homeDb(homeId).list.findMany({
    select: { id: true, _count: { select: { items: { where: { updatedAt: { gte: since } } } } } },
  });
  return new Map(lists.map((list) => [list.id, list._count.items]));
}

/**
 * The lists in the order the dashboard offers them: most used first, then the one with
 * more on it, then the newest — so a home that has not used anything lately still gets
 * an order that means something, and two runs never disagree about a tie.
 */
export function byUse<T extends { id: string; createdAt: Date; _count: { items: number } }>(
  lists: readonly T[],
  uses: ReadonlyMap<string, number>,
): T[] {
  return [...lists].sort(
    (a, b) =>
      (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0) ||
      b._count.items - a._count.items ||
      b.createdAt.getTime() - a.createdAt.getTime() ||
      a.id.localeCompare(b.id),
  );
}
