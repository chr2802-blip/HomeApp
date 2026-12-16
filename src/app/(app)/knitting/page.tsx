import Link from "next/link";
import { requireHomeUser } from "@/lib/auth";
import { ownDb } from "@/lib/own-db";
import { EmptyState, PageHeader } from "@/components/ui";
import { FormDialog } from "@/components/form-dialog";
import { PhotoThumb } from "@/components/photo";
import { KnitProjectFields } from "@/components/knit-fields";
import { createKnitProject } from "@/app/actions/knitting";
import { sayIn, type Say } from "@/lib/copy/say";
import { KNITTING } from "@/lib/copy/wardrobe";
import { KNIT, KNIT_STATUS, KNIT_ABBR } from "@/lib/copy/knitting";
import { STATUS_ORDER, knitDays, needleClashes, projectStatus, type ProjectStatus } from "@/lib/knitting";
import { readDayInZone, todayInZone } from "@/lib/time";
import { DATE } from "@/lib/copy/dates";
import type { HomeLanguage } from "@prisma/client";

/** The line under a project's name: when it starts, or how long it has been, or took, on the needles. */
function timeLine(project: { startedOn: string | null }, status: ProjectStatus, days: number | null, say: Say, language: HomeLanguage) {
  if (status === "PLANNED" || days === null) {
    return project.startedOn
      ? say(KNIT.startsOn, { day: readDayInZone(project.startedOn, DATE.dayMonth, language) })
      : say(KNIT.startsWhen);
  }
  return status === "FINISHED" ? say(KNIT.tookDays, { count: days }) : say(KNIT.daysKnitting, { count: days });
}

/**
 * Every knitting project this person has — theirs, not the home's, so read through
 * `ownDb` — grouped by where it is: on the needles, planned, finished.
 */
export default async function KnittingPage() {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const language = user.homeLanguage;
  const today = todayInZone();

  const projects = await ownDb(user.id).knitProject.findMany({
    select: {
      id: true,
      name: true,
      startedOn: true,
      finishedOn: true,
      photoId: true,
      yarns: { select: { name: true }, orderBy: { createdAt: "asc" } },
      needles: { select: { id: true, size: true, kind: true, lengthCm: true } },
    },
    orderBy: [{ startedOn: "desc" }, { createdAt: "desc" }],
  });

  const clashes = needleClashes(projects);
  const groups = STATUS_ORDER.map((status) => ({
    status,
    projects: projects.filter((project) => projectStatus(project, today) === status),
  })).filter((group) => group.projects.length > 0);

  return (
    <div>
      <PageHeader title={say(KNITTING.projectsTitle)} description={say(KNIT.privateNote)} />

      {projects.length === 0 ? (
        <EmptyState icon="🧶">
          <p className="font-medium text-slate-700">{say(KNIT.emptyTitle)}</p>
          <p className="mt-1">{say(KNIT.emptyBody)}</p>
        </EmptyState>
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <section key={group.status}>
              <h2 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                {say(KNIT_STATUS[group.status])} · {group.projects.length}
              </h2>
              <ul className="space-y-2">
                {group.projects.map((project) => {
                  const status = projectStatus(project, today);
                  const busy = project.needles.some((needle) => clashes.has(needle.id));
                  const yarnNames = [...new Set(project.yarns.map((yarn) => yarn.name))].join(", ");
                  return (
                    <li key={project.id}>
                      <Link
                        href={`/knitting/${project.id}`}
                        className="press-card flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm"
                      >
                        <PhotoThumb photoId={project.photoId} alt="" emoji="🧶" className="h-16 w-16 text-2xl" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-slate-800">{project.name}</p>
                          <p className="truncate text-xs text-slate-500">{timeLine(project, status, knitDays(project, today), say, language)}</p>
                          {yarnNames && <p className="truncate text-xs text-slate-500">{yarnNames}</p>}
                          {busy && status !== "FINISHED" && (
                            <p className="truncate text-xs text-amber-700">⚠︎ {say(KNIT.needlesBusy)}</p>
                          )}
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      <p className="mt-8 text-center">
        <Link href="/knitting/abbreviations" className="press-text tap-inline text-sm font-medium text-[var(--accent-text)] underline underline-offset-4">
          {say(KNIT_ABBR.link)} ›
        </Link>
      </p>

      <FormDialog
        triggerLabel={say(KNIT.newProject)}
        triggerShape="fab"
        title={say(KNIT.newProject)}
        submitLabel={say(KNIT.addProject)}
        action={createKnitProject}
      >
        <KnitProjectFields language={language} idPrefix="new-project" />
      </FormDialog>
    </div>
  );
}
