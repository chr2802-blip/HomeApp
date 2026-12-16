import type { ownDb } from "@/lib/own-db";
import type { KnitReading } from "@/lib/knit-reading";

/**
 * The needles a pattern's reading lists, written onto the projects knitted from it that
 * have no needles yet. **Only onto an empty list**: a needle somebody typed, or changed
 * because their gauge is not the pattern's, is theirs, and reading again never puts the
 * pattern's back beside it. Once written they are ordinary needles — edited, shifted a
 * size and deleted like any other.
 */
export async function fillProjectNeedles(
  db: ReturnType<typeof ownDb>,
  ownerId: string,
  projectIds: string[],
  reading: KnitReading | null,
): Promise<void> {
  if (!reading || reading.needles.length === 0 || projectIds.length === 0) return;
  const projects = await db.knitProject.findMany({
    where: { id: { in: projectIds }, needles: { none: {} } },
    select: { id: true },
  });
  if (projects.length === 0) return;
  await db.knitNeedle.createMany({
    data: projects.flatMap((project) =>
      reading.needles.map((needle) => ({ ownerId, projectId: project.id, size: needle.size, kind: needle.kind, lengthCm: needle.lengthCm })),
    ),
  });
}
