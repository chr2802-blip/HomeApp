import { requireHomeUser } from "@/lib/auth";
import { ownDb } from "@/lib/own-db";
import { PageHeader } from "@/components/ui";
import { KnitPatternShare } from "@/components/knit-pattern-share";
import { sayIn } from "@/lib/copy/say";
import { KNIT_PATTERN } from "@/lib/copy/knitting";

/**
 * Where a PDF shared from the phone lands: the service worker has kept the file, and this
 * page hands it to the add sheet, already open, for a name, its yarn and its project.
 */
export default async function SharePatternPage({ searchParams }: { searchParams: Promise<{ missed?: string }> }) {
  const { missed } = await searchParams;
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const projects = await ownDb(user.id).knitProject.findMany({
    where: { finishedOn: null },
    select: { id: true, name: true },
    orderBy: { createdAt: "desc" },
  });
  return (
    <div>
      <PageHeader title={say(KNIT_PATTERN.add)} />
      <KnitPatternShare projects={projects} missed={missed === "1"} />
    </div>
  );
}
