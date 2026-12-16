import { notFound } from "next/navigation";
import { requireHomeUser } from "@/lib/auth";
import { ownDb } from "@/lib/own-db";
import { KnitPatternReader } from "@/components/knit-pattern-reader";

/** A kept pattern read on its own, from the library: no project, so no mark to keep. */
export default async function PatternPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireHomeUser();
  const pattern = await ownDb(user.id).knitPattern.findUnique({
    where: { id },
    select: { id: true, name: true, partCount: true, complete: true },
  });
  if (!pattern?.complete) notFound();

  return <KnitPatternReader patternId={pattern.id} partCount={pattern.partCount} title={pattern.name} closeHref="/patterns" />;
}
