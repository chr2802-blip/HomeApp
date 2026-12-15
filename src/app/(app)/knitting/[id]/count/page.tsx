import { notFound } from "next/navigation";
import { requireHomeUser } from "@/lib/auth";
import { ownDb } from "@/lib/own-db";
import { KnitCounterScreen } from "@/components/knit-counter";

/** How many of a counter's presses the log drawer shows, newest first. */
const LOG_SHOWN = 60;

/**
 * A project's row counter, across the whole screen. `?c=` names which of its counters;
 * none, or one no longer there, is the first.
 */
export default async function KnitCountPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ c?: string }>;
}) {
  const [{ id }, { c }] = await Promise.all([params, searchParams]);
  const user = await requireHomeUser();
  const project = await ownDb(user.id).knitProject.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      counters: {
        select: {
          id: true,
          name: true,
          count: true,
          target: true,
          updatedAt: true,
          log: { select: { count: true, at: true }, orderBy: { at: "desc" }, take: LOG_SHOWN },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!project || project.counters.length === 0) notFound();

  const counters = project.counters.map(({ log, ...counter }) => ({
    ...counter,
    updatedAt: counter.updatedAt.getTime(),
    log: log.map((entry) => ({ count: entry.count, at: entry.at.getTime() })),
  }));
  const active = counters.find((counter) => counter.id === c) ?? counters[0];

  return (
    <KnitCounterScreen
      key={active.id}
      projectName={project.name}
      closeHref={`/knitting/${project.id}`}
      counters={counters}
      activeId={active.id}
    />
  );
}
