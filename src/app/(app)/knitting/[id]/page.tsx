import { notFound } from "next/navigation";
import { requireHomeUser } from "@/lib/auth";
import { ownDb } from "@/lib/own-db";
import { Button, ButtonLink, Card } from "@/components/ui";
import { FormDialog } from "@/components/form-dialog";
import { ItemMenu } from "@/components/item-menu";
import { PhotoBanner } from "@/components/photo";
import { KnitCostFields, KnitCounterFields, KnitNeedleFields, KnitProjectFields, KnitYarnFields } from "@/components/knit-fields";
import { namesInWords } from "@/lib/pantry";
import {
  addKnitCost,
  addKnitCounter,
  addKnitNeedle,
  deleteKnitCost,
  shiftKnitNeedles,
  updateKnitCost,
  addKnitYarn,
  deleteKnitNeedle,
  updateKnitNeedle,
  deleteKnitCounter,
  deleteKnitProject,
  deleteKnitYarn,
  updateKnitCounter,
  updateKnitProject,
  updateKnitYarn,
} from "@/app/actions/knitting";
import { sayIn } from "@/lib/copy/say";
import { KNIT, KNIT_PATTERN, KNIT_STATUS } from "@/lib/copy/knitting";
import { KnitPatternAdd } from "@/components/knit-pattern-add";
import { Chip } from "@/components/pantry-row";
import { setKnitProjectPattern } from "@/app/actions/knit-patterns";
import { KnitSteps } from "@/components/knit-steps";
import { glossaryFor } from "@/lib/knit-glossary";
import { readKnitReading } from "@/lib/knit-reading";
import { DATE } from "@/lib/copy/dates";
import { formatOre, knitDays, mixedLots, needleClashes, needleName, pressedLabel, projectCost, projectStatus, yarnCost } from "@/lib/knitting";
import { readDayInZone, todayInZone } from "@/lib/time";

/** One line of the facts card: what it is, and its answer. */
function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-5 py-3">
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="min-w-0 text-right font-medium break-words">{children}</dd>
    </div>
  );
}

function SectionHeading({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-3">
      <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{children}</h2>
      {action}
    </div>
  );
}

/**
 * One knitting project: its facts, its row counters (each a way into the counting
 * screen), the yarn bought for it with the price added up, and the notes.
 */
export default async function KnitProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const language = user.homeLanguage;

  // Another person's project is simply not found: the owner is in the query.
  const project = await ownDb(user.id).knitProject.findUnique({
    where: { id },
    include: {
      yarns: { orderBy: { createdAt: "asc" } },
      costs: { orderBy: { createdAt: "asc" } },
      stepNotes: { select: { step: true, text: true } },
      counters: {
        orderBy: { createdAt: "asc" },
        include: { log: { select: { at: true }, orderBy: { at: "desc" }, take: 1 } },
      },
      needles: { orderBy: [{ size: "asc" }, { createdAt: "asc" }] },
      pattern: {
        select: {
          id: true,
          name: true,
          reading: true,
          yarns: { select: { name: true, amount: true }, orderBy: { position: "asc" } },
        },
      },
    },
  });
  if (!project) notFound();

  const patterns = await ownDb(user.id).knitPattern.findMany({
    where: { complete: true },
    select: { id: true, name: true },
    orderBy: { createdAt: "desc" },
  });

  // Every project's needles and days, to tell which of this one's are also wanted elsewhere.
  const everyProject = await ownDb(user.id).knitProject.findMany({
    select: { id: true, name: true, startedOn: true, finishedOn: true, needles: { select: { id: true, size: true, kind: true, lengthCm: true } } },
  });

  const now = new Date();
  const today = todayInZone(now);
  const status = projectStatus(project, today);
  const days = knitDays(project, today);
  const clashes = needleClashes(everyProject);
  const cost = projectCost(project);
  const reading = project.pattern ? readKnitReading(project.pattern.reading) : null;
  const glossary = reading
    ? glossaryFor({
        own: await ownDb(user.id).knitAbbreviation.findMany({ select: { short: true, meaning: true } }),
        pattern: reading.abbreviations,
        texts: reading.steps.map((one) => one.text),
        language,
      })
    : [];
  const mixed = mixedLots(project.yarns);

  return (
    <>
      <div className="mb-6 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold tracking-tight break-words">{project.name}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {days === null
              ? project.startedOn
                ? say(KNIT.startsOn, { day: readDayInZone(project.startedOn, DATE.dayMonthYear, language) })
                : say(KNIT_STATUS[status])
              : status === "FINISHED"
                ? say(KNIT.tookDays, { count: days })
                : say(KNIT.daysKnitting, { count: days })}
          </p>
        </div>
        <ItemMenu
          name="id"
          id={project.id}
          label={project.name}
          editTitle={say(KNIT.editProject)}
          editAction={updateKnitProject}
          deleteTitle={say(KNIT.deleteProject)}
          deleteMessage={say(KNIT.deleteProjectMessage, { name: project.name })}
          deleteAction={deleteKnitProject}
          className="-mr-2"
        >
          <KnitProjectFields project={project} language={language} idPrefix={`edit-${project.id}`} />
        </ItemMenu>
      </div>

      {project.photoId && <PhotoBanner photoId={project.photoId} alt="" className="mb-4" />}

      <section className="mb-6" data-knit-project-pattern>
        <SectionHeading
          action={
            patterns.length > 0 && (
              <FormDialog
                triggerLabel={project.pattern ? say(KNIT_PATTERN.change) : say(KNIT_PATTERN.choose)}
                triggerShape="icon"
                triggerVariant="secondary"
                triggerIcon={project.pattern ? "pencil" : "plus"}
                title={project.pattern ? say(KNIT_PATTERN.change) : say(KNIT_PATTERN.choose)}
                submitLabel={say(KNIT_PATTERN.choose)}
                action={setKnitProjectPattern}
              >
                <input type="hidden" name="projectId" value={project.id} />
                <div className="flex flex-wrap gap-2">
                  {patterns.map((pattern) => (
                    <Chip key={pattern.id} name="patternId" value={pattern.id} defaultChecked={pattern.id === project.pattern?.id}>
                      {pattern.name}
                    </Chip>
                  ))}
                  <Chip name="patternId" value="" defaultChecked={!project.pattern}>
                    {say(KNIT_PATTERN.remove)}
                  </Chip>
                </div>
              </FormDialog>
            )
          }
        >
          {say(KNIT_PATTERN.heading)}
        </SectionHeading>
        {project.pattern ? (
          <>
          <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <span className="grid h-12 w-10 shrink-0 place-items-center rounded-lg bg-[color-mix(in_srgb,var(--accent)_14%,white)] text-[10px] font-bold text-[var(--accent-text)]">
              PDF
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{project.pattern.name}</p>
              {project.pattern.yarns.length > 0 && (
                <p className="truncate text-xs text-slate-500">
                  🧶 {project.pattern.yarns.map((yarn) => (yarn.amount ? `${yarn.name} · ${yarn.amount}` : yarn.name)).join(", ")}
                </p>
              )}
            </div>
            <ButtonLink href={`/knitting/${project.id}/pattern`} className="shrink-0">
              {say(KNIT_PATTERN.read)}
            </ButtonLink>
          </div>
          <KnitSteps
            projectId={project.id}
            patternId={project.pattern.id}
            reading={reading}
            size={project.size}
            step={project.step}
            notes={Object.fromEntries(project.stepNotes.map((note) => [note.step, note.text]))}
            glossary={glossary}
          />
          </>
        ) : (
          <Card className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-500">{say(KNIT_PATTERN.noneYet)}</p>
            <KnitPatternAdd projects={[]} projectId={project.id} trigger="button" />
          </Card>
        )}
      </section>

      <section className="mb-6">
        <SectionHeading
          action={
            <FormDialog
              triggerLabel={say(KNIT.addCounter)}
              triggerShape="icon"
              triggerVariant="create"
              title={say(KNIT.addCounter)}
              submitLabel={say(KNIT.addCounter)}
              action={addKnitCounter}
            >
              <input type="hidden" name="projectId" value={project.id} />
              <KnitCounterFields language={language} idPrefix="new-counter" />
            </FormDialog>
          }
        >
          {say(KNIT.countersHeading)}
        </SectionHeading>
        {project.counters.length === 0 ? (
          <Card className="text-sm text-slate-500">{say(KNIT.noCounters)}</Card>
        ) : (
          <ul className="space-y-2">
            {project.counters.map((counter) => {
              const share = counter.target ? Math.min(1, counter.count / counter.target) : null;
              return (
                <li
                  key={counter.id}
                  className="relative flex items-center gap-3 overflow-hidden rounded-2xl border border-slate-200 bg-white py-3 pr-2 pl-4 shadow-sm"
                  data-knit-counter
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-slate-500">{counter.name}</p>
                    <p className="text-2xl font-semibold tabular-nums">
                      {counter.target
                        ? say(KNIT.countOfTarget, { count: counter.count, target: counter.target })
                        : counter.count}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {counter.log[0]
                        ? say(KNIT.lastPressed, { when: pressedLabel(counter.log[0].at, now, language) })
                        : say(KNIT.neverPressed)}
                    </p>
                  </div>
                  <ButtonLink href={`/knitting/${project.id}/count?c=${counter.id}`} className="shrink-0">
                    {say(KNIT.startCounting)}
                  </ButtonLink>
                  <ItemMenu
                    name="id"
                    id={counter.id}
                    label={counter.name}
                    editTitle={say(KNIT.editCounter)}
                    editAction={updateKnitCounter}
                    deleteTitle={say(KNIT.deleteCounter)}
                    deleteMessage={say(KNIT.deleteCounterMessage, { name: counter.name })}
                    deleteAction={deleteKnitCounter}
                  >
                    <KnitCounterFields counter={counter} language={language} idPrefix={`edit-${counter.id}`} />
                  </ItemMenu>
                  {share !== null && (
                    <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1 bg-slate-100">
                      <span className="block h-full bg-[var(--accent)]" style={{ width: `${share * 100}%` }} />
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="mb-6">
        <SectionHeading
          action={
            <FormDialog
              triggerLabel={say(KNIT.addNeedle)}
              triggerShape="icon"
              triggerVariant="create"
              title={say(KNIT.addNeedle)}
              submitLabel={say(KNIT.addNeedle)}
              action={addKnitNeedle}
            >
              <input type="hidden" name="projectId" value={project.id} />
              <KnitNeedleFields language={language} idPrefix="new-needle" />
            </FormDialog>
          }
        >
          {say(KNIT.needlesHeading)}
        </SectionHeading>
        <Card padded={false}>
          {project.needles.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">{say(KNIT.noNeedles)}</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {project.needles.map((needle) => {
                const name = needleName(needle, language);
                const others = clashes.get(needle.id);
                return (
                  <li key={needle.id} className="flex items-start gap-2 py-3 pr-2 pl-5" data-knit-needle>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium break-words">{name}</p>
                      {others && (
                        <p className="mt-1 flex items-start gap-1 text-xs text-amber-700" data-needle-clash>
                          <span aria-hidden="true">⚠︎</span>
                          <span>
                            {say(KNIT.needleInUse, { names: namesInWords(others.map((other) => other.name), language) })}
                          </span>
                        </p>
                      )}
                    </div>
                    <ItemMenu
                      name="id"
                      id={needle.id}
                      label={name}
                      className="-mt-1.5"
                      editTitle={say(KNIT.editNeedle)}
                      editAction={updateKnitNeedle}
                      deleteTitle={say(KNIT.deleteNeedle)}
                      deleteMessage={say(KNIT.deleteNeedleMessage, { name })}
                      deleteAction={deleteKnitNeedle}
                    >
                      <KnitNeedleFields needle={needle} language={language} idPrefix={`edit-${needle.id}`} />
                    </ItemMenu>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        {(reading?.gauge || project.needles.length > 0) && (
          <div className="mt-2 space-y-2 px-1" data-needle-gauge>
            {reading?.gauge && <p className="text-xs text-slate-500">{say(KNIT.gaugeLine, { gauge: reading.gauge })}</p>}
            {project.needles.length > 0 && (
              <>
                {reading && reading.needles.length > 0 && <p className="text-xs text-slate-500">{say(KNIT.needlesFromPattern)}</p>}
                <form action={shiftKnitNeedles} className="flex gap-2">
                  <input type="hidden" name="projectId" value={project.id} />
                  <Button type="submit" name="direction" value="-1" variant="secondary" className="flex-1 text-sm">
                    − {say(KNIT.needlesDown)}
                  </Button>
                  <Button type="submit" name="direction" value="1" variant="secondary" className="flex-1 text-sm">
                    + {say(KNIT.needlesUp)}
                  </Button>
                </form>
              </>
            )}
          </div>
        )}
      </section>

      <section className="mb-6">
        <SectionHeading
          action={
            <FormDialog
              triggerLabel={say(KNIT.addYarn)}
              triggerShape="icon"
              triggerVariant="create"
              title={say(KNIT.addYarn)}
              submitLabel={say(KNIT.addYarn)}
              action={addKnitYarn}
            >
              <input type="hidden" name="projectId" value={project.id} />
              <KnitYarnFields language={language} idPrefix="new-yarn" />
            </FormDialog>
          }
        >
          {say(KNIT.yarnHeading)}
        </SectionHeading>
        <Card padded={false}>
          {project.yarns.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">{say(KNIT.noYarn)}</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {project.yarns.map((yarn) => {
                const lineCost = yarnCost(yarn);
                return (
                  <li key={yarn.id} className="flex items-start gap-2 py-3 pr-2 pl-5" data-knit-yarn>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium break-words">{yarn.name}</p>
                      <p className="text-sm text-slate-500">
                        {[
                          yarn.color,
                          yarn.batch ? say(KNIT.lot, { batch: yarn.batch }) : null,
                          say(KNIT.skeinCount, { count: yarn.skeins }),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      {mixed.has(yarn.id) && (
                        <p className="mt-1 flex items-start gap-1 text-xs text-amber-700">
                          <span aria-hidden="true">⚠︎</span>
                          {say(KNIT.mixedLots)}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 pt-0.5 text-sm font-medium tabular-nums">
                      {lineCost !== null ? formatOre(lineCost, language) : "–"}
                    </span>
                    <ItemMenu
                      name="id"
                      id={yarn.id}
                      label={yarn.name}
                      className="-mt-1.5"
                      editTitle={say(KNIT.editYarn)}
                      editAction={updateKnitYarn}
                      deleteTitle={say(KNIT.deleteYarn)}
                      deleteMessage={say(KNIT.deleteYarnMessage, { name: yarn.name })}
                      deleteAction={deleteKnitYarn}
                    >
                      <KnitYarnFields yarn={yarn} language={language} idPrefix={`edit-${yarn.id}`} />
                    </ItemMenu>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </section>

      <section className="mb-6">
        <SectionHeading
          action={
            <FormDialog
              triggerLabel={say(KNIT.addCost)}
              triggerShape="icon"
              triggerVariant="create"
              title={say(KNIT.addCost)}
              submitLabel={say(KNIT.addCost)}
              action={addKnitCost}
            >
              <input type="hidden" name="projectId" value={project.id} />
              <KnitCostFields language={language} idPrefix="new-cost" />
            </FormDialog>
          }
        >
          {say(KNIT.costsHeading)}
        </SectionHeading>
        <Card padded={false}>
          {project.costs.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">{say(KNIT.noCosts)}</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {project.costs.map((line) => (
                <li key={line.id} className="flex items-center gap-2 py-2 pr-2 pl-5" data-knit-cost>
                  <p className="min-w-0 flex-1 font-medium break-words">{line.name}</p>
                  <span className="shrink-0 text-sm font-medium tabular-nums">{formatOre(line.amount, language)}</span>
                  <ItemMenu
                    name="id"
                    id={line.id}
                    label={line.name}
                    editTitle={say(KNIT.editCost)}
                    editAction={updateKnitCost}
                    deleteTitle={say(KNIT.deleteCost)}
                    deleteMessage={say(KNIT.deleteCostMessage, { name: line.name })}
                    deleteAction={deleteKnitCost}
                  >
                    <KnitCostFields cost={line} language={language} idPrefix={`edit-${line.id}`} />
                  </ItemMenu>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      <Card padded={false} className="mb-6">
        <dl className="text-sm">
          {project.costs.length > 0 && (
            <>
              <div className="flex justify-between px-5 pt-3">
                <dt className="text-slate-500">{say(KNIT.yarnTotal)}</dt>
                <dd className="tabular-nums">{formatOre(cost.yarn, language)}</dd>
              </div>
              <div className="flex justify-between px-5 pt-1">
                <dt className="text-slate-500">{say(KNIT.otherTotal)}</dt>
                <dd className="tabular-nums">{formatOre(cost.other, language)}</dd>
              </div>
            </>
          )}
          <div className="flex justify-between px-5 py-3 text-base font-semibold" data-knit-total>
            <dt>{say(KNIT.total)}</dt>
            <dd className="tabular-nums">{formatOre(cost.total, language)}</dd>
          </div>
          {!cost.complete && <p className="px-5 pb-3 text-xs text-slate-500">{say(KNIT.totalIncomplete)}</p>}
        </dl>
      </Card>

      <Card padded={false} className="mb-4">
        <dl className="divide-y divide-slate-100">
          <Fact label={say(KNIT.startedOn)}>
            {project.startedOn ? readDayInZone(project.startedOn, DATE.dayMonthYear, language) : "–"}
          </Fact>
          <Fact label={say(KNIT.finishedOn)}>
            {project.finishedOn ? readDayInZone(project.finishedOn, DATE.dayMonthYear, language) : "–"}
          </Fact>
          {project.patternUrl && (
            <Fact label={say(KNIT.patternUrl)}>
              <a
                href={project.patternUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="press-text tap-inline text-[var(--accent-text)] underline"
              >
                {say(KNIT.openPattern)}
              </a>
            </Fact>
          )}
        </dl>
      </Card>

      {project.notes && (
        <Card className="mb-4">
          <h2 className="mb-1 text-xs font-semibold text-slate-500 uppercase">{say(KNIT.notes)}</h2>
          <p className="whitespace-pre-line text-slate-700">{project.notes}</p>
        </Card>
      )}
    </>
  );
}
