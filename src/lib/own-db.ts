import { prisma } from "./prisma";

/**
 * The models that belong to one person rather than to a home — a wardrobe is whoever
 * wears it, whichever household they happen to be reading. Each carries `ownerId`.
 *
 * Kept by hand, unlike homeDb's half, because there are few and "this is a person's
 * own" is a decision, not a column: `User.activeHomeId` is a column too.
 * `tests/unit/own-db.test.ts` holds every model with an `ownerId` to this list.
 */
export const OWNED_MODELS = ["WardrobeItem", "KnitProject", "KnitYarn", "KnitCost", "KnitCounter", "KnitCountLog", "KnitNeedle", "KnitPattern", "KnitPatternPart", "KnitPatternYarn", "KnitStashYarn", "KnitStepNote", "KnitAbbreviation"] as const;
const OWNED = new Set<string>(OWNED_MODELS);

const FILTERED = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
  "update",
  "updateMany",
  "delete",
  "deleteMany",
]);

type Args = Record<string, unknown>;

/**
 * A Prisma client bound to one person, the way `homeDb` is bound to one home: every
 * query against a model they own carries their id, and every row created is stamped
 * with it. A query that forgets the owner returns nothing rather than somebody else's
 * clothes. Any other model is refused — this client is for a person's own things only.
 */
export function ownDb(ownerId: string) {
  return prisma.$extends({
    name: "owner-scope",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (!OWNED.has(model)) {
            throw new Error(`ownDb cannot scope ${model}: it is not a person's own. Use homeDb.`);
          }
          const scoped = { ...(args as Args) };
          if (FILTERED.has(operation)) {
            scoped.where = { ...((scoped.where as Args) ?? {}), ownerId };
          } else if (operation === "create") {
            scoped.data = { ...((scoped.data as Args) ?? {}), ownerId };
          } else if (operation === "createMany") {
            const data = scoped.data as Args | Args[];
            scoped.data = Array.isArray(data) ? data.map((row) => ({ ...row, ownerId })) : { ...data, ownerId };
          } else if (operation === "upsert") {
            // Found only among their own rows, and created as theirs: another person's row
            // under the same unique key is not found, and the create then fails on the key
            // rather than overwriting it.
            scoped.where = { ...((scoped.where as Args) ?? {}), ownerId };
            scoped.create = { ...((scoped.create as Args) ?? {}), ownerId };
          } else {
            throw new Error(`ownDb does not know how to scope "${operation}" on ${model}.`);
          }
          return query(scoped);
        },
      },
    },
  });
}
