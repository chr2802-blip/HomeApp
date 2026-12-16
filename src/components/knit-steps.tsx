"use client";

import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { KnitStepText } from "./knit-step-text";
import type { GlossEntry } from "@/lib/knit-glossary";
import { useLanguage } from "@/components/language-provider";
import { sayIn } from "@/lib/copy/say";
import { KNIT_PATTERN } from "@/lib/copy/knitting";
import { Button, Textarea } from "@/components/ui";
import { Modal, ModalBody, ModalFooter } from "@/components/modal";
import { AiOverlay, type AiWait } from "@/components/ai-overlay";
import { clampIndex, stepCount, stepSections, stepText, type KnitReading } from "@/lib/knit-reading";
import { countKnitStep, saveKnitStepNote, setKnitSize, setKnitStep } from "@/app/actions/knit-patterns";
import type { KnitReadResponse } from "@/app/api/knit-patterns/[id]/read/route";

/** The typical wait, mirrored from `KNIT_READ_SECONDS` (that module pulls in the SDK). */
const READ_SECONDS = 45;

/**
 * A project's pattern as steps: the size it is knitted in, the step the knitter is on
 * with that size's numbers filled in, and a way to count the step when it is a count.
 * Before the pattern has been read, the offer to read it.
 *
 * Size and step are optimistic and sent as the place to land on, never "one more", so a
 * press arriving twice lands in the same place.
 */
export function KnitSteps({
  projectId,
  patternId,
  reading,
  size,
  step,
  notes = {},
  glossary = [],
}: {
  projectId: string;
  patternId: string;
  reading: KnitReading | null;
  size: number | null;
  step: number | null;
  /** The knitter's notes on the steps, by step index. */
  notes?: Record<number, string>;
  /** The abbreviations the steps may use, explained (`glossaryFor`). */
  glossary?: GlossEntry[];
}) {
  const say = sayIn(useLanguage());
  const router = useRouter();
  const [reading_, setReadingPending] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [, startTransition] = useTransition();
  const [shownSize, setShownSize] = useOptimistic(size);
  const [shownStep, setShownStep] = useOptimistic(step);
  const [counting, setCounting] = useState(false);
  const [shownNotes, setShownNote] = useOptimistic(notes, (all, [index, text]: [number, string]) => {
    const next = { ...all };
    if (text.trim()) next[index] = text.trim();
    else delete next[index];
    return next;
  });
  const [noteFor, setNoteFor] = useState<number | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [noteError, setNoteError] = useState(false);

  function openNote(index: number) {
    setNoteDraft(shownNotes[index] ?? "");
    setNoteError(false);
    setNoteFor(index);
  }

  function saveNote(index: number, text: string) {
    setNoteFor(null);
    startTransition(async () => {
      setShownNote([index, text]);
      const saved = await saveKnitStepNote(projectId, index, text);
      if (!saved) {
        setNoteError(true);
        setNoteDraft(text);
        setNoteFor(index);
      }
      router.refresh();
    });
  }

  const wait: AiWait = {
    title: say(KNIT_PATTERN.readTitle),
    detail: say(KNIT_PATTERN.readDetail),
    stages: [say(KNIT_PATTERN.readStagePages), say(KNIT_PATTERN.readStageSteps), say(KNIT_PATTERN.readStageSizes)],
    expectedSeconds: READ_SECONDS,
  };

  async function read() {
    setReadError(null);
    setReadingPending(true);
    try {
      const response = await fetch(`/api/knit-patterns/${patternId}/read`, { method: "POST" });
      const answer = response.ok ? ((await response.json()) as KnitReadResponse) : null;
      if (answer?.ok) {
        setShowAll(false);
        router.refresh();
      } else {
        setReadError(
          answer?.reason === "not-pattern"
            ? say(KNIT_PATTERN.readNotPattern)
            : answer?.reason === "too-big"
              ? say(KNIT_PATTERN.readTooBig)
              : answer?.reason === "over-limit"
                ? say(KNIT_PATTERN.readOverLimit)
                : answer?.reason === "too-many"
                  ? say(KNIT_PATTERN.tooMany, { minutes: answer.minutes ?? 15 })
                  : say(KNIT_PATTERN.readFailed),
        );
      }
    } catch {
      setReadError(say(KNIT_PATTERN.readFailed));
    } finally {
      setReadingPending(false);
    }
  }

  const overlay = <AiOverlay active={reading_} wait={wait} />;

  if (!reading) {
    return (
      <div className="mt-3 rounded-2xl border border-dashed border-slate-300 p-4" data-knit-steps="unread">
        <p className="text-sm text-slate-600">{say(KNIT_PATTERN.readHint)}</p>
        {readError && (
          <p role="alert" className="mt-2 text-sm text-red-600">
            {readError}
          </p>
        )}
        <Button type="button" className="mt-3" onClick={read} disabled={reading_}>
          ✨ {say(KNIT_PATTERN.readSteps)}
        </Button>
        {overlay}
      </div>
    );
  }

  const sizeCount = reading.sizes.length;
  const current = clampIndex(shownStep, reading.steps.length);
  const currentStep = current === null ? null : reading.steps[current];
  const target = currentStep ? stepCount(currentStep, shownSize, sizeCount) : null;

  function chooseSize(next: number | null) {
    startTransition(async () => {
      setShownSize(next);
      await setKnitSize(projectId, next);
      router.refresh();
    });
  }

  function goTo(next: number | null) {
    startTransition(async () => {
      setShownStep(next);
      await setKnitStep(projectId, next);
      router.refresh();
    });
  }

  async function count() {
    setCounting(true);
    const counterId = await countKnitStep(projectId);
    if (counterId) router.push(`/knitting/${projectId}/count?c=${counterId}`);
    else setCounting(false);
  }

  return (
    <div className="mt-3 space-y-3" data-knit-steps="read">
      {sizeCount > 0 && (
        <div>
          <p className="mb-1.5 text-xs text-slate-500">
            {shownSize === null ? say(KNIT_PATTERN.chooseSize) : say(KNIT_PATTERN.size)}
          </p>
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label={say(KNIT_PATTERN.size)}>
            {reading.sizes.map((label, index) => (
              <button
                key={index}
                type="button"
                role="radio"
                aria-checked={shownSize === index}
                data-knit-size={index}
                onClick={() => chooseSize(shownSize === index ? null : index)}
                className={`press-button min-h-8 shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium ${
                  shownSize === index
                    ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                    : "border-slate-300 bg-white text-slate-700"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {currentStep && current !== null ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" data-knit-step={current}>
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-xs font-semibold tracking-wide text-[var(--accent-text)] uppercase">
              {say(KNIT_PATTERN.stepOf, { n: current + 1, count: reading.steps.length })}
            </p>
            {currentStep.section && <p className="truncate text-xs text-slate-500">{currentStep.section}</p>}
          </div>
          <KnitStepText
            text={stepText(currentStep, shownSize, sizeCount)}
            glossary={glossary}
            className="mt-2 text-lg leading-snug"
          />
          {shownNotes[current] ? (
            <button
              type="button"
              onClick={() => openNote(current)}
              className="press-card mt-3 flex w-full gap-2 rounded-xl bg-[color-mix(in_srgb,var(--accent)_8%,white)] p-3 text-left text-sm text-slate-700"
              data-knit-step-note
            >
              <span aria-hidden>📝</span>
              <span className="min-w-0 flex-1 whitespace-pre-line">{shownNotes[current]}</span>
              <span className="sr-only">{say(KNIT_PATTERN.editNote)}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openNote(current)}
              className="press-text tap-inline mt-2 text-sm text-[var(--accent-text)]"
            >
              📝 {say(KNIT_PATTERN.addNote)}
            </button>
          )}
          {target !== null && (
            <Button type="button" variant="secondary" className="mt-3 w-full" onClick={count} disabled={counting}>
              {say(KNIT_PATTERN.countStep, { n: target, what: currentStep.what ?? say(KNIT_PATTERN.times) })}
            </Button>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button type="button" variant="secondary" onClick={() => goTo(current - 1)} disabled={current === 0}>
              ← {say(KNIT_PATTERN.previousStep)}
            </Button>
            <Button
              type="button"
              onClick={() => goTo(current + 1)}
              disabled={current === reading.steps.length - 1}
            >
              {say(KNIT_PATTERN.nextStep)} →
            </Button>
          </div>
          {current === reading.steps.length - 1 && (
            <p className="mt-2 text-center text-sm text-slate-500">{say(KNIT_PATTERN.lastStep)}</p>
          )}
        </div>
      ) : (
        <Button type="button" className="w-full" onClick={() => goTo(0)}>
          {say(KNIT_PATTERN.begin)}
        </Button>
      )}

      <Button type="button" variant="ghost" className="w-full" onClick={() => setShowAll(true)}>
        {say(KNIT_PATTERN.allSteps)} · {say(KNIT_PATTERN.stepCount, { n: reading.steps.length })}
      </Button>

      <Modal open={showAll} onClose={() => setShowAll(false)} title={say(KNIT_PATTERN.allSteps)}>
        <ModalBody>
          {stepSections(reading).map((group, groupIndex) => (
            <div key={groupIndex} className="mb-4">
              {group.section && (
                <h3 className="mb-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">{group.section}</h3>
              )}
              <ol className="space-y-1.5">
                {group.steps.map(({ index, step: one }) => (
                  <li key={index}>
                    <button
                      type="button"
                      data-knit-step-row={index}
                      aria-current={index === current ? "step" : undefined}
                      onClick={() => {
                        goTo(index);
                        setShowAll(false);
                      }}
                      className={`press-card flex w-full gap-3 rounded-xl border p-3 text-left text-sm ${
                        index === current
                          ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_8%,white)]"
                          : "border-slate-200 bg-white"
                      }`}
                    >
                      <span className="w-6 shrink-0 font-semibold text-slate-400 tabular-nums">{index + 1}</span>
                      <span className="min-w-0">
                        <span className="block whitespace-pre-line">{stepText(one, shownSize, sizeCount)}</span>
                        {shownNotes[index] && (
                          <span className="mt-1 block text-xs whitespace-pre-line text-slate-500">📝 {shownNotes[index]}</span>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          ))}
          {readError && (
            <p role="alert" className="text-sm text-red-600">
              {readError}
            </p>
          )}
        </ModalBody>
        <ModalFooter>
          <div className="w-full">
            {Object.keys(shownNotes).length > 0 && (
              <p className="mb-2 text-xs text-slate-500">{say(KNIT_PATTERN.notesGoOnRead)}</p>
            )}
            <Button type="button" variant="secondary" onClick={read} disabled={reading_}>
              ✨ {say(KNIT_PATTERN.readAgain)}
            </Button>
          </div>
        </ModalFooter>
      </Modal>

      <Modal
        open={noteFor !== null}
        onClose={() => setNoteFor(null)}
        title={say(KNIT_PATTERN.noteTitle, { n: (noteFor ?? 0) + 1 })}
      >
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            if (noteFor !== null) saveNote(noteFor, noteDraft);
          }}
        >
          <ModalBody>
            <Textarea
              aria-label={say(KNIT_PATTERN.noteTitle, { n: (noteFor ?? 0) + 1 })}
              value={noteDraft}
              onChange={(event) => setNoteDraft(event.target.value)}
              rows={4}
              maxLength={1000}
              placeholder={say(KNIT_PATTERN.notePlaceholder)}
              autoFocus
              data-knit-note-field
            />
          </ModalBody>
          <ModalFooter>
            {noteError && (
              <p role="alert" className="mb-2 w-full text-sm text-red-600">
                {say(KNIT_PATTERN.noteFailed)}
              </p>
            )}
            <div className="flex w-full gap-2">
              <Button type="submit" className="flex-1">
                {say(KNIT_PATTERN.saveNote)}
              </Button>
              {noteFor !== null && shownNotes[noteFor] && (
                <Button type="button" variant="secondary" onClick={() => saveNote(noteFor, "")}>
                  {say(KNIT_PATTERN.removeNote)}
                </Button>
              )}
            </div>
          </ModalFooter>
        </form>
      </Modal>
      {overlay}
    </div>
  );
}
