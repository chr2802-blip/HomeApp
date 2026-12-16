import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ownDb } from "@/lib/own-db";
import { partSize, startsLikePdf } from "@/lib/knit-pattern";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; part: string }> };

/**
 * One part of a pattern's PDF, sent in (POST) or read back (GET). Parts exist because
 * Vercel refuses a body over 4.5 MB either way (`PART_BYTES`).
 *
 * The pattern is looked up through `ownDb`, so somebody else's id is simply not found.
 * The session cookie is `SameSite=Lax`, so another site cannot post here as the owner.
 */
async function find(id: string) {
  const user = await getCurrentUser();
  if (!user) return null;
  const pattern = await ownDb(user.id).knitPattern.findUnique({
    where: { id },
    select: { id: true, size: true, partCount: true, complete: true },
  });
  return pattern ? { user, pattern } : null;
}

function readIndex(raw: string, partCount: number) {
  const index = Number(raw);
  return Number.isInteger(index) && index >= 0 && index < partCount ? index : null;
}

export async function POST(request: Request, { params }: Params) {
  const { id, part } = await params;
  const found = await find(id);
  if (!found) return new NextResponse(null, { status: 404 });
  const { user, pattern } = found;
  // A finished pattern is immutable: its parts are served as such, for a year.
  if (pattern.complete) return new NextResponse(null, { status: 409 });
  const index = readIndex(part, pattern.partCount);
  if (index === null) return new NextResponse(null, { status: 404 });

  const expected = partSize(pattern.size, index);
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > expected) return new NextResponse(null, { status: 413 });

  const data = new Uint8Array(await request.arrayBuffer());
  if (data.length !== expected) return new NextResponse(null, { status: 400 });
  if (index === 0 && !startsLikePdf(data)) return new NextResponse(null, { status: 415 });

  const db = ownDb(user.id);
  // Sent twice (a retry after a lost answer) is the same bytes in the same place.
  await db.knitPatternPart.deleteMany({ where: { patternId: pattern.id, index } });
  await db.knitPatternPart.create({ data: { ownerId: user.id, patternId: pattern.id, index, data } });
  return new NextResponse(null, { status: 204 });
}

export async function GET(_request: Request, { params }: Params) {
  const { id, part } = await params;
  const found = await find(id);
  if (!found || !found.pattern.complete) return new NextResponse(null, { status: 404 });
  const index = readIndex(part, found.pattern.partCount);
  if (index === null) return new NextResponse(null, { status: 404 });

  const row = await ownDb(found.user.id).knitPatternPart.findUnique({
    where: { patternId_index: { patternId: found.pattern.id, index } },
    select: { data: true },
  });
  if (!row) return new NextResponse(null, { status: 404 });

  return new NextResponse(Buffer.from(row.data), {
    headers: {
      "content-type": "application/octet-stream",
      // A finished pattern's parts never change, so a pattern opened once opens again
      // at the needles with no signal, out of the browser's own cache.
      "cache-control": "private, max-age=31536000, immutable",
    },
  });
}
