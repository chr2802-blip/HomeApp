import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/**
 * Serves a stored picture to somebody in the home it belongs to.
 *
 * Anything they cannot reach is not found rather than refused — the same answer as an id
 * that never existed, which is the only answer that tells an outsider nothing. There are
 * no public picture URLs: a household's photographs are behind the same session as
 * everything else it keeps here.
 *
 * `?size=thumb` gives the small copy stored alongside. Which one is wanted is decided
 * by the page, because only the page knows whether it is drawing one picture or twenty.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user?.homeId) return new Response("Not found", { status: 404 });

  /*
   * Every home they belong to, and the one they have open. Not homeDb, which would bind
   * this to the home on screen: the header's switcher and the homes page draw the other
   * households' own pictures while a different one is being read, and those are theirs
   * to see. The home on screen is in the set for a super admin, who reads a household
   * without joining it — and is nobody else's way in, since nobody else can have one
   * open that they are not a member of.
   */
  const reachable = (homeId: string) =>
    homeId === user.homeId || user.homes.some((home) => home.id === homeId);

  /*
   * A person's own picture is the one photograph here that is not really the home's.
   * It is filed under whichever home they were reading when they chose it — an upload
   * has to be filed somewhere — and the people who share a *different* home with them
   * would otherwise be served a 404 where their housemate's face should be. So a
   * picture somebody is using as their own is reachable by anyone they share a home
   * with, which includes themselves. Asked only once the home check has already failed,
   * so the ordinary case still costs one query.
   */
  const isHousematesOwnPicture = async (id: string) => {
    if (user.homes.length === 0) return false;
    const owner = await prisma.user.findFirst({
      where: {
        photoId: id,
        memberships: { some: { homeId: { in: user.homes.map((home) => home.id) } } },
      },
      select: { id: true },
    });
    return owner !== null;
  };

  /*
   * And a recipe's picture is seen wherever the recipe is: it stays filed under the home
   * the recipe lives in, and the homes it is shared with draw the same card.
   */
  const isOnASharedRecipe = async (id: string) =>
    (await prisma.recipeShare.count({
      where: { recipe: { photoId: id }, homeId: { in: [user.homeId!, ...user.homes.map((home) => home.id)] } },
    })) > 0;

  const thumb = new URL(request.url).searchParams.get("size") === "thumb";

  /*
   * Who may see it is asked of the row's home alone, before a byte is read: reading the
   * picture first spent a megabyte of the database's bandwidth on every id anybody
   * guessed, only to answer "not found" after it.
   */
  const found = await prisma.photo.findUnique({ where: { id }, select: { homeId: true } });
  if (!found) return new Response("Not found", { status: 404 });
  if (!reachable(found.homeId) && !(await isHousematesOwnPicture(id)) && !(await isOnASharedRecipe(id))) {
    return new Response("Not found", { status: 404 });
  }

  // Only the copy being served is selected: the other one is the same picture again,
  // and pulling both into the server's memory to return one would double every read.
  const photo = thumb
    ? await prisma.photo.findUnique({ where: { id }, select: { contentType: true, thumbBytes: true } })
    : await prisma.photo.findUnique({ where: { id }, select: { contentType: true, bytes: true } });
  // Deleted between the two reads.
  if (!photo) return new Response("Not found", { status: 404 });

  const bytes = "thumbBytes" in photo ? photo.thumbBytes : photo.bytes;

  return new Response(new Uint8Array(bytes), {
    headers: {
      "content-type": photo.contentType,
      "content-length": String(bytes.length),
      /*
       * A picture is never edited in place — replacing one stores a new row with a new
       * id — so what this URL answers can never change, and the browser is told it may
       * keep the answer for good. `private`, because it is one household's picture and
       * no shared cache has any business holding it.
       */
      "cache-control": "private, max-age=31536000, immutable",
      "content-disposition": "inline",
      "x-content-type-options": "nosniff",
    },
  });
}
