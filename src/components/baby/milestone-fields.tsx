"use client";

import { useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { Input, Label } from "@/components/ui";
import { PhotoField } from "@/components/photo-field";
import { sayIn } from "@/lib/copy/say";
import { MILESTONES, MILESTONE_SUGGESTIONS } from "@/lib/copy/baby";
import {
  MAX_MILESTONE_NOTE_LENGTH,
  MAX_MILESTONE_TITLE_LENGTH,
  MILESTONE_EMOJI_CHOICES,
  MILESTONE_EMOJI_FIELD,
  SUGGESTED_MILESTONES,
  guessMilestoneFace,
} from "@/lib/baby-milestones";

export type MilestoneDraft = {
  title: string;
  date: string;
  note: string | null;
  emoji: string | null;
  photoId: string | null;
};

/**
 * What a milestone is written as: what happened (with the classic firsts offered as chips
 * under the field, while it is a new one), the day, a few words more, its icon and a
 * picture. A chip fills the title and leaves the icon on "pick for me", which then guesses
 * the chip's own face from the words — never a stored guess.
 */
export function MilestoneFields({ milestone, today, bornOn }: { milestone?: MilestoneDraft; today: string; bornOn: string | null }) {
  const say = sayIn(useLanguage());
  const [title, setTitle] = useState(milestone?.title ?? "");
  const [emoji, setEmoji] = useState(milestone?.emoji ?? "");
  const guessed = guessMilestoneFace(title);

  return (
    <>
      <div className="space-y-1">
        <Label htmlFor="milestone-title">{say(MILESTONES.whatHappened)}</Label>
        <Input
          id="milestone-title"
          name="title"
          required
          maxLength={MAX_MILESTONE_TITLE_LENGTH}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          className="h-12 text-base"
        />
      </div>

      {!milestone && (
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{say(MILESTONES.ideas)}</p>
          <div className="-mx-1 flex flex-wrap gap-1.5">
            {SUGGESTED_MILESTONES.map((suggestion) => {
              const words = say(MILESTONE_SUGGESTIONS[suggestion.key]);
              const chosen = title === words;
              return (
                <button
                  key={suggestion.key}
                  type="button"
                  aria-pressed={chosen}
                  onClick={() => setTitle(words)}
                  className={`press-button inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 py-1 text-sm ${
                    chosen
                      ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                      : "border-slate-200 bg-white text-slate-700"
                  }`}
                >
                  <span aria-hidden>{suggestion.emoji}</span>
                  {words}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="space-y-1">
        <Label htmlFor="milestone-date">{say(MILESTONES.day)}</Label>
        <Input
          id="milestone-date"
          name="date"
          type="date"
          required
          max={today}
          min={bornOn ?? undefined}
          defaultValue={milestone?.date ?? today}
          className="h-12 text-base"
        />
      </div>

      <div className="space-y-1">
        <Label htmlFor="milestone-note">{say(MILESTONES.note)}</Label>
        <textarea
          id="milestone-note"
          name="note"
          rows={3}
          maxLength={MAX_MILESTONE_NOTE_LENGTH}
          defaultValue={milestone?.note ?? ""}
          placeholder={say(MILESTONES.notePlaceholder)}
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-800 placeholder:text-slate-400 focus:border-[var(--accent)] focus:outline-none"
        />
      </div>

      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium text-slate-700">{say(MILESTONES.face)}</legend>
        <input type="hidden" name={MILESTONE_EMOJI_FIELD} value={emoji} />
        <div className="-mx-1 flex gap-1 overflow-x-auto pb-1">
          <FaceChoice selected={emoji === ""} onClick={() => setEmoji("")} label={say(MILESTONES.guessFace)}>
            <span className="text-xs font-semibold leading-tight">{guessed}</span>
          </FaceChoice>
          {MILESTONE_EMOJI_CHOICES.map((face) => (
            <FaceChoice key={face} selected={emoji === face} onClick={() => setEmoji(face)} label={face}>
              <span className="text-xl leading-none">{face}</span>
            </FaceChoice>
          ))}
        </div>
      </fieldset>

      <PhotoField defaultPhotoId={milestone?.photoId ?? null} label={say(MILESTONES.photo)} />
    </>
  );
}

function FaceChoice({
  selected,
  onClick,
  label,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={label}
      onClick={onClick}
      className={`press-icon flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 ${
        selected ? "border-[var(--accent)] accent-tint-bg" : "border-transparent bg-slate-50"
      }`}
    >
      {children}
    </button>
  );
}
