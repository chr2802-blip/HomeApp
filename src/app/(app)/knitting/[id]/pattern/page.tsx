import { notFound } from "next/navigation";
import { requireHomeUser } from "@/lib/auth";
import { ownDb } from "@/lib/own-db";
import { KnitPatternReader } from "@/components/knit-pattern-reader";

/**
 * A project's pattern, read at the needles, with the project's mark on the line the
 * knitter has got to.
 */
export default async function ProjectPatternPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireHomeUser();
  const project = await ownDb(user.id).knitProject.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      markPage: true,
      markY: true,
      pattern: { select: { id: true, name: true, partCount: true, complete: true } },
    },
  });
  if (!project?.pattern?.complete) notFound();

  return (
    <KnitPatternReader
      patternId={project.pattern.id}
      partCount={project.pattern.partCount}
      title={project.name}
      subtitle={project.pattern.name}
      closeHref={`/knitting/${project.id}`}
      projectId={project.id}
      mark={project.markPage !== null && project.markY !== null ? { page: project.markPage, y: project.markY } : null}
    />
  );
}
