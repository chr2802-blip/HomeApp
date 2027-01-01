import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { ownDb } from "@/lib/own-db";
import { takeAttempt } from "@/lib/rate-limit";
import { MAX_READ_BYTES, readKnitPattern } from "@/lib/knit-read";
import { fillProjectNeedles } from "@/lib/knit-pattern-needles";

export const dynamic = "force-dynamic";

/**
 * Room for a whole pattern to be read: `READ_ROUTE_SECONDS` in `knit-read.ts`, written
 * out because Next reads `maxDuration` statically.
 */
export const maxDuration = 300;

export type KnitReadResponse =
  | { ok: true; steps: number }
  | { ok: false; reason: "unavailable" | "over-limit" | "too-big" | "not-pattern" | "too-many"; minutes?: number };

/**
 * Reads one of the person's patterns into steps (`readKnitPattern`) and stores it.
 *
 * A route rather than a server action, for the time it takes: an action runs under the
 * `maxDuration` of whichever page called it. The answer is stored whether or not the
 * phone is still waiting, so a pattern read while the knitter went elsewhere is read.
 *
 * Reading again replaces the steps, so what pointed into the old ones is let go: each
 * project knitting it forgets its size and step, and a counter made for a step becomes
 * an ordinary counter, keeping its count.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user?.homeId) return new NextResponse(null, { status: 401 });
  const db = ownDb(user.id);
  const pattern = await db.knitPattern.findUnique({
    where: { id },
    select: { id: true, complete: true, size: true },
  });
  if (!pattern || !pattern.complete) return new NextResponse(null, { status: 404 });

  // Everything that can refuse is asked before the PDF is: it is up to 40 MB out of the database.
  if (pattern.size > MAX_READ_BYTES) return NextResponse.json<KnitReadResponse>({ ok: false, reason: "too-big" });
  const limit = await takeAttempt("knit-read", user.id);
  if (!limit.allowed) {
    return NextResponse.json<KnitReadResponse>({ ok: false, reason: "too-many", minutes: limit.retryAfterMinutes });
  }

  const parts = await db.knitPatternPart.findMany({
    where: { patternId: pattern.id },
    orderBy: { index: "asc" },
    select: { data: true },
  });
  const pdf = Buffer.concat(parts.map((part) => Buffer.from(part.data)));
  const outcome = await readKnitPattern(pdf, user.homeId);
  if (!outcome.ok) return NextResponse.json<KnitReadResponse>({ ok: false, reason: outcome.reason });

  const projects = await db.knitProject.findMany({ where: { patternId: pattern.id }, select: { id: true } });
  const projectIds = projects.map((project) => project.id);
  await db.$transaction([
    db.knitPattern.update({
      where: { id: pattern.id },
      data: { reading: outcome.reading as unknown as Prisma.InputJsonValue },
    }),
    db.knitProject.updateMany({ where: { id: { in: projectIds } }, data: { size: null, step: null } }),
    db.knitCounter.updateMany({ where: { projectId: { in: projectIds }, step: { not: null } }, data: { step: null } }),
    db.knitStepNote.deleteMany({ where: { projectId: { in: projectIds } } }),
  ]);
  await fillProjectNeedles(db, user.id, projectIds, outcome.reading);

  revalidatePath("/patterns", "layout");
  for (const projectId of projectIds) revalidatePath(`/knitting/${projectId}`, "layout");
  return NextResponse.json<KnitReadResponse>({ ok: true, steps: outcome.reading.steps.length });
}
