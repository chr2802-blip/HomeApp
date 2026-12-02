"use client";

import { Fragment, useEffect, useState, useTransition } from "react";
import { useLanguage } from "@/components/language-provider";
import { Modal } from "@/components/modal";
import { DialogForm } from "@/components/form-dialog";
import { ItemMenu } from "@/components/item-menu";
import { MenuItem } from "@/components/context-menu";
import { EmptyState } from "@/components/ui";
import { PhotoThumb, photoUrl } from "@/components/photo";
import { PhotoOpener } from "@/components/photo-opener";
import { sayIn } from "@/lib/copy/say";
import { MILESTONES } from "@/lib/copy/baby";
import { DATE } from "@/lib/copy/dates";
import { readDayInZone } from "@/lib/time";
import { MILESTONE_BIG_FIELD, ageOn, milestoneFace, monthOf } from "@/lib/baby-milestones";
import { createMilestone, deleteMilestone, setMilestoneBig, updateMilestone } from "@/app/actions/baby-milestones";
import { MilestoneFields, type MilestoneDraft } from "./milestone-fields";
import { MILESTONE_ADD } from "./milestone-events";

export type MilestoneRow = MilestoneDraft & { id: string };

/**
 * The baby's firsts as a timeline, newest at the top, a heading per month. On a phone the
 * line runs down the left with every card beside it — alternating sides needs a width a
 * phone does not have; from `md` up the cards take turns either side of a line down the
 * middle. Each card: the face (or picture), what happened, how old the baby was, the note,
 * and the day in a column of its own, as a calendar page.
 *
 * A big milestone (`big`) is a card of its own across the whole timeline, line and all:
 * the picture (or the face, large) across the top, then the day, the title in a larger
 * serif, the age and the note. "Only the big ones" narrows the timeline to them — a short
 * story of the baby — and is offered only once there is one; it starts off on every visit.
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
  const [onlyBig, setOnlyBig] = useState(false);
  const anyBig = milestones.some((milestone) => milestone.big);
  const shown = onlyBig && anyBig ? milestones.filter((milestone) => milestone.big) : milestones;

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
        <>
        {anyBig && (
          <div className="mb-4 flex">
            <button
              type="button"
              aria-pressed={onlyBig}
              onClick={() => setOnlyBig((on) => !on)}
              className={`press-button inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium ${
                onlyBig ? "border-[var(--accent)] bg-[var(--accent)] text-white" : "border-slate-200 bg-white text-slate-700"
              }`}
            >
              <span aria-hidden>★</span>
              {say(MILESTONES.onlyBig)}
            </button>
          </div>
        )}
        <ol className="relative pb-4">
          {/* The line itself: left on a phone, down the middle from md up. */}
          <span aria-hidden className="absolute top-2 bottom-0 left-[11px] w-0.5 rounded-full bg-[var(--accent-line)] md:left-1/2 md:-ml-px" />
          {shown.map((milestone, at) => {
            const month = monthOf(milestone.date);
            const heading = at === 0 || monthOf(shown[at - 1]!.date) !== month;
            // A big card spans the line, so the small ones either side of it start afresh.
            const side = milestone.big ? "left" : index++ % 2 === 0 ? "left" : "right";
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
        </>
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
  const menu = (
    <ItemMenu
      name="milestoneId"
      id={milestone.id}
      label={milestone.title}
      editTitle={say(MILESTONES.edit)}
      editAction={updateMilestone}
      deleteTitle={say(MILESTONES.deleteTitle)}
      deleteMessage={say(MILESTONES.deleteMessage)}
      deleteAction={deleteMilestone}
      extraItems={<BigToggle id={milestone.id} big={milestone.big} />}
      className="-mt-1 -mr-2"
    >
      <MilestoneFields milestone={milestone} today={today} bornOn={bornOn} />
    </ItemMenu>
  );

  if (milestone.big) {
    const day = milestone.date.slice(8, 10).replace(/^0/, "");
    return (
      <li data-milestone={milestone.id} data-big className="relative mb-5 pt-1">
        {/* A star on the line in place of the dot, where the card meets it. */}
        <span
          aria-hidden
          className="absolute top-0 left-0 z-[1] flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent)] text-xs text-white shadow-sm ring-4 ring-[var(--band)] md:left-1/2 md:-ml-3"
        >
          ★
        </span>
        <article className="overflow-hidden rounded-3xl bg-white shadow-md md:mx-auto md:max-w-md">
          {milestone.photoId ? (
            // Its own banner rather than `PhotoBanner`, whose rounded corners would show inside the card's.
            <PhotoOpener photoId={milestone.photoId} alt={milestone.title} className="block h-52 w-full bg-slate-100">
              {/* eslint-disable-next-line @next/next/no-img-element -- served from a session-checked route */}
              <img src={photoUrl(milestone.photoId)} alt={milestone.title} loading="lazy" className="h-full w-full object-cover" />
            </PhotoOpener>
          ) : (
            <div aria-hidden className="accent-tint-bg flex h-40 items-center justify-center text-6xl leading-none">
              {face}
            </div>
          )}
          <div className="p-5">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent-text)]">
                  <span aria-hidden>★</span> {say(MILESTONES.big)} · {day}. {readDayInZone(milestone.date, DATE.month, language)} {milestone.date.slice(0, 4)}
                </p>
                <h3 className="mt-1 font-display text-2xl leading-tight text-slate-900">{milestone.title}</h3>
                {age && <p className="mt-0.5 text-sm font-medium text-[var(--accent-text)]">{age}</p>}
              </div>
              {menu}
            </div>
            {milestone.note && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">{milestone.note}</p>}
          </div>
        </article>
      </li>
    );
  }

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
            {menu}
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

/** "Make it a big one" and back, in the card's three dots: says what it should end up as. */
function BigToggle({ id, big }: { id: string; big: boolean }) {
  const say = sayIn(useLanguage());
  const [, start] = useTransition();
  return (
    <MenuItem
      icon="star"
      onSelect={() =>
        start(async () => {
          const form = new FormData();
          form.set("milestoneId", id);
          form.set(MILESTONE_BIG_FIELD, big ? "off" : "on");
          await setMilestoneBig(form);
        })
      }
    >
      {say(big ? MILESTONES.makeSmall : MILESTONES.makeBig)}
    </MenuItem>
  );
}
