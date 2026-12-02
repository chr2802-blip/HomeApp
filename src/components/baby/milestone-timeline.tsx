"use client";

import { Fragment, useEffect, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { Modal } from "@/components/modal";
import { DialogForm } from "@/components/form-dialog";
import { ItemMenu } from "@/components/item-menu";
import { EmptyState } from "@/components/ui";
import { PhotoThumb } from "@/components/photo";
import { PhotoOpener } from "@/components/photo-opener";
import { sayIn } from "@/lib/copy/say";
import { MILESTONES } from "@/lib/copy/baby";
import { DATE } from "@/lib/copy/dates";
import { readDayInZone } from "@/lib/time";
import { ageOn, milestoneFace, monthOf } from "@/lib/baby-milestones";
import { createMilestone, deleteMilestone, updateMilestone } from "@/app/actions/baby-milestones";
import { MilestoneFields, type MilestoneDraft } from "./milestone-fields";
import { MILESTONE_ADD } from "./milestone-events";

export type MilestoneRow = MilestoneDraft & { id: string };

/**
 * The baby's firsts as a timeline, newest at the top, a heading per month. On a phone the
 * line runs down the left with every card beside it — alternating sides needs a width a
 * phone does not have; from `md` up the cards take turns either side of a line down the
 * middle. Each card: the face (or picture), what happened, how old the baby was, the note,
 * and the day in a column of its own, as a calendar page.
 */
export function MilestoneTimeline({
  milestones,
  babyName,
  bornOn,
  today,
}: {
  milestones: MilestoneRow[];
  babyName: string;
  bornOn: string | null;
  today: string;
}) {
  const language = useLanguage();
  const say = sayIn(language);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    const open = () => setAdding(true);
    window.addEventListener(MILESTONE_ADD, open);
    return () => window.removeEventListener(MILESTONE_ADD, open);
  }, []);

  const close = () => setAdding(false);
  let index = 0;

  return (
    <div className="mx-auto max-w-3xl">
      <Modal open={adding} onClose={close} title={say(MILESTONES.add)}>
        {/* Keyed on opening, so a second milestone starts blank rather than as the first. */}
        {adding && (
          <DialogForm action={createMilestone} submitLabel={say(MILESTONES.save)} onDone={close} onCancel={close}>
            <MilestoneFields today={today} bornOn={bornOn} />
          </DialogForm>
        )}
      </Modal>

      {milestones.length === 0 ? (
        <EmptyState art="home">
          <p className="font-display text-lg text-slate-800">{say(MILESTONES.emptyTitle)}</p>
          <p className="mt-1">{say(MILESTONES.emptyHint)}</p>
        </EmptyState>
      ) : (
        <ol className="relative pb-4">
          {/* The line itself: left on a phone, down the middle from md up. */}
          <span aria-hidden className="absolute top-2 bottom-0 left-[11px] w-0.5 rounded-full bg-[var(--accent-line)] md:left-1/2 md:-ml-px" />
          {milestones.map((milestone, at) => {
            const month = monthOf(milestone.date);
            const heading = at === 0 || monthOf(milestones[at - 1]!.date) !== month;
            const side = index++ % 2 === 0 ? "left" : "right";
            return (
              <Fragment key={milestone.id}>
                {heading && (
                  <li className="relative mb-3 mt-5 pl-9 first:mt-0 md:pl-0 md:text-center">
                    <span className="relative z-[1] inline-block rounded-full bg-[var(--band)] px-3 py-1 text-xs font-semibold uppercase tracking-wide text-slate-600">
                      {readDayInZone(`${month}-01`, MILESTONES.monthName, language)} {month.slice(0, 4)}
                    </span>
                  </li>
                )}
                <MilestoneCard
                  milestone={milestone}
                  side={side}
                  age={ageOn(bornOn, milestone.date, language)}
                  babyName={babyName}
                  bornOn={bornOn}
                  today={today}
                />
              </Fragment>
            );
          })}
        </ol>
      )}
    </div>
  );
}

function MilestoneCard({
  milestone,
  side,
  age,
  bornOn,
  today,
}: {
  milestone: MilestoneRow;
  side: "left" | "right";
  age: string | null;
  babyName: string;
  bornOn: string | null;
  today: string;
}) {
  const language = useLanguage();
  const say = sayIn(language);
  const face = milestoneFace(milestone);

  return (
    <li data-milestone={milestone.id} className={`relative mb-4 pl-9 md:w-1/2 md:pl-0 ${side === "left" ? "md:pr-8" : "md:ml-auto md:pl-8"}`}>
      {/* The dot on the line, level with the card's date. */}
      <span
        aria-hidden
        className={`absolute top-6 left-[5px] h-3.5 w-3.5 rounded-full border-[3px] border-[var(--band)] bg-[var(--accent)] shadow-sm ${
          side === "left" ? "md:right-[-7px] md:left-auto" : "md:left-[-7px]"
        }`}
      />
      <article className="flex overflow-hidden rounded-2xl bg-white shadow-sm">
        <div className="min-w-0 flex-1 p-4">
          <div className="flex items-start gap-3">
            {/* A picture takes the icon's place, and opens across the screen when pressed. */}
            {milestone.photoId ? (
              <PhotoOpener photoId={milestone.photoId} alt={milestone.title} className="h-12 w-12 shrink-0 overflow-hidden rounded-xl">
                <PhotoThumb photoId={milestone.photoId} alt={milestone.title} className="h-full w-full" />
              </PhotoOpener>
            ) : (
              <span aria-hidden className="accent-tint-bg flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-2xl leading-none">
                {face}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <h3 className="font-display text-lg leading-snug text-slate-900">{milestone.title}</h3>
              {age && <p className="mt-0.5 text-sm font-medium text-[var(--accent-text)]">{age}</p>}
            </div>
            <ItemMenu
              name="milestoneId"
              id={milestone.id}
              label={say(MILESTONES.actionsFor, { title: milestone.title })}
              editTitle={say(MILESTONES.edit)}
              editAction={updateMilestone}
              deleteTitle={say(MILESTONES.deleteTitle)}
              deleteMessage={say(MILESTONES.deleteMessage)}
              deleteAction={deleteMilestone}
              className="-mt-1 -mr-2"
            >
              <MilestoneFields milestone={milestone} today={today} bornOn={bornOn} />
            </ItemMenu>
          </div>
          {milestone.note && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">{milestone.note}</p>}
        </div>
        <div className="flex w-16 shrink-0 flex-col items-center justify-center border-l border-slate-100 px-1 py-3 text-center">
          <span className="text-xs font-medium text-slate-500">{readDayInZone(milestone.date, DATE.month, language)}</span>
          <span className="font-display text-2xl leading-tight text-slate-900">{milestone.date.slice(8, 10).replace(/^0/, "")}</span>
          <span className="text-xs text-slate-500">{milestone.date.slice(0, 4)}</span>
        </div>
      </article>
    </li>
  );
}
