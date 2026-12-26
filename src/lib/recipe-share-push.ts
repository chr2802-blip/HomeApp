import { prisma } from "./prisma";
import { sendPushToUsers } from "./push";
import { modulesOn } from "./modules";
import { HOME_PARAM } from "./other-home";
import { namesInWords } from "./pantry";
import { sayIn } from "./copy/say";
import { APP } from "./copy/app";

/**
 * Tells everybody in the homes a recipe was just shared with, one notification per home
 * however many recipes, in that home's own language — a person in two of them hears about
 * each. Not whoever shared it, and not a home that has switched its recipes off.
 *
 * Plain `prisma`: the homes told are not the one the person is in. Runs in `after`, and
 * never throws — a share is made whether or not anybody's phone could be reached.
 */
export async function tellHomesOfShares({
  fromHomeId,
  byUserId,
  shares,
}: {
  fromHomeId: string;
  byUserId: string;
  shares: { homeId: string; recipeIds: string[] }[];
}): Promise<void> {
  try {
    const [from, homes, recipes] = await Promise.all([
      prisma.home.findUnique({ where: { id: fromHomeId }, select: { name: true } }),
      prisma.home.findMany({
        where: { id: { in: shares.map((share) => share.homeId) } },
        select: { id: true, language: true, hiddenModules: true, members: { select: { userId: true } } },
      }),
      prisma.recipe.findMany({
        where: { id: { in: shares.flatMap((share) => share.recipeIds) } },
        select: { id: true, title: true },
        orderBy: { title: "asc" },
      }),
    ]);
    if (!from) return;

    await Promise.all(
      homes.map(async (home) => {
        if (!modulesOn(home.hiddenModules).includes("food")) return;
        const ids = new Set(shares.find((share) => share.homeId === home.id)?.recipeIds);
        const shared = recipes.filter((recipe) => ids.has(recipe.id));
        if (shared.length === 0) return;
        const page = shared.length === 1 ? `/recipes/${shared[0]!.id}` : "/recipes";
        await sendPushToUsers(
          home.members.map((member) => member.userId).filter((id) => id !== byUserId),
          {
            title: sayIn(home.language)(APP.push.recipesShared, { count: shared.length, home: from.name }),
            body: namesInWords(shared.map((recipe) => recipe.title), home.language),
            // Named, because the home open on the phone may be another of theirs.
            url: `${page}?${HOME_PARAM}=${home.id}`,
          },
        );
      }),
    );
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "recipe_share_push_failed",
        message: error instanceof Error ? error.message : String(error),
      }),
    );
  }
}
