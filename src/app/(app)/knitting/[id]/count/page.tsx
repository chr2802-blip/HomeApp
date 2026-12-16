import { notFound } from "next/navigation";
import { requireHomeUser } from "@/lib/auth";
import { glossaryFor } from "@/lib/knit-glossary";
import { ownDb } from "@/lib/own-db";
import { KnitCounterScreen } from "@/components/knit-counter";
import { readKnitReading, stepText } from "@/lib/knit-reading";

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
      size: true,
      step: true,
      pattern: { select: { reading: true } },
      stepNotes: { select: { step: true, text: true } },
      counters: {
        select: {
          id: true,
          name: true,
          count: true,
          target: true,
          step: true,
          updatedAt: true,
          log: { select: { count: true, at: true }, orderBy: { at: "desc" }, take: LOG_SHOWN },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!project || project.counters.length === 0) notFound();

  const counters = project.counters.map(({ log, ...counter }) => ({
    id: counter.id,
    name: counter.name,
    count: counter.count,
    target: counter.target,
    updatedAt: counter.updatedAt.getTime(),
    log: log.map((entry) => ({ count: entry.count, at: entry.at.getTime() })),
  }));
  const active = counters.find((counter) => counter.id === c) ?? counters[0];

  // The step the active counter counts for, if it was made from one, read for the size.
  const reading = readKnitReading(project.pattern?.reading);
  const stepIndex = project.counters.find((counter) => counter.id === active.id)?.step ?? null;
  const step = reading && stepIndex !== null ? reading.steps[stepIndex] : undefined;
  const glossary =
    reading && step
      ? glossaryFor({
          own: await ownDb(user.id).knitAbbreviation.findMany({ select: { short: true, meaning: true } }),
          pattern: reading.abbreviations,
          texts: reading.steps.map((one) => one.text),
          language: user.homeLanguage,
        })
      : [];
  const stepShown = step
    ? {
        text: stepText(step, project.size, reading!.sizes.length),
        projectId: project.id,
        index: stepIndex!,
        glossary,
        note: project.stepNotes.find((note) => note.step === stepIndex)?.text ?? null,
        canGoOn: project.step === stepIndex && stepIndex! < reading!.steps.length - 1,
      }
    : null;

  return (
    <KnitCounterScreen
      key={active.id}
      projectName={project.name}
      closeHref={`/knitting/${project.id}`}
      counters={counters}
      activeId={active.id}
      step={stepShown}
    />
  );
}
