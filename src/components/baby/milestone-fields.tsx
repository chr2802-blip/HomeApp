"use client";

import { useRef, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { Input, Label } from "@/components/ui";
import { uploadPhoto } from "@/components/photo-field";
import { photoUrl } from "@/components/photo";
import { PhotoError } from "@/lib/downscale";
import { PHOTO_FIELD } from "@/lib/photo-file";
import { PHOTOS } from "@/lib/copy/photos";
import { sayIn } from "@/lib/copy/say";
import { MILESTONES, MILESTONE_SUGGESTIONS } from "@/lib/copy/baby";
import {
  MAX_MILESTONE_NOTE_LENGTH,
  MAX_MILESTONE_TITLE_LENGTH,
  MILESTONE_BIG_FIELD,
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
  big: boolean;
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
          {/* One row, scrolled sideways, so the day and the note stay near the top. */}
          <div data-sideways className="-mx-5 flex gap-1.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
            {SUGGESTED_MILESTONES.map((suggestion) => {
              const words = say(MILESTONE_SUGGESTIONS[suggestion.key]);
              const chosen = title === words;
              return (
                <button
                  key={suggestion.key}
                  type="button"
                  aria-pressed={chosen}
                  onClick={() => setTitle(words)}
                  className={`press-button inline-flex min-h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-sm ${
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

      <FaceOrPhoto
        title={title}
        initialEmoji={milestone?.emoji ?? ""}
        initialPhotoId={milestone?.photoId ?? null}
      />

      {/* An unticked box says nothing, so a hidden "off" goes first and a tick's "on" wins. */}
      <div className="space-y-1">
        <input type="hidden" name={MILESTONE_BIG_FIELD} value="off" />
        <label className="press-text flex min-h-8 items-center gap-2 text-sm font-medium text-slate-700">
          <input
            type="checkbox"
            name={MILESTONE_BIG_FIELD}
            value="on"
            defaultChecked={milestone?.big ?? false}
            className="h-4 w-4 rounded border-slate-300 accent-[var(--accent)]"
          />
          <span aria-hidden>★</span> {say(MILESTONES.big)}
        </label>
        <p className="text-xs text-slate-500">{say(MILESTONES.bigHint)}</p>
      </div>
    </>
  );
}

/**
 * The milestone's face on the timeline: a picture, the app's guess from the title, or an
 * icon — one row of choices, and choosing one lets go of the others. A picture is
 * uploaded the moment it is picked (`uploadPhoto`), like every picture here, and the form
 * carries its id; choosing an icon afterwards takes the picture off.
 */
function FaceOrPhoto({ title, initialEmoji, initialPhotoId }: { title: string; initialEmoji: string; initialPhotoId: string | null }) {
  const language = useLanguage();
  const say = sayIn(language);
  const [emoji, setEmoji] = useState(initialEmoji);
  const [photoId, setPhotoId] = useState<string | null>(initialPhotoId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const icon = (face: string) => {
    setEmoji(face);
    setPhotoId(null);
  };

  async function choose(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      setPhotoId(await uploadPhoto(file, language));
    } catch (cause) {
      setError(cause instanceof PhotoError ? cause.message : say(PHOTOS.couldNotUpload));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    // min-w-0: a fieldset is as wide as its content by default, and its row of icons
    // would push the whole sheet sideways on a phone.
    <fieldset className="min-w-0 space-y-1.5">
      <legend className="text-sm font-medium text-slate-700">{say(MILESTONES.face)}</legend>
      <input type="hidden" name={MILESTONE_EMOJI_FIELD} value={emoji} />
      <input type="hidden" name={PHOTO_FIELD} value={photoId ?? ""} />
      <input
        ref={input}
        type="file"
        accept="image/*"
        aria-label={say(MILESTONES.pickPhoto)}
        className="sr-only"
        disabled={busy}
        onChange={(event) => choose(event.target.files?.[0])}
      />
      <div data-sideways className="-mx-5 flex gap-1 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
        <FaceChoice selected={photoId !== null} onClick={() => input.current?.click()} label={say(MILESTONES.pickPhoto)}>
          {photoId ? (
            // eslint-disable-next-line @next/next/no-img-element -- served from a session-checked route
            <img src={photoUrl(photoId, "thumb")} alt="" className="h-full w-full rounded-[10px] object-cover" />
          ) : (
            <svg viewBox="0 0 24 24" aria-hidden className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
              <circle cx="12" cy="13" r="3.5" />
            </svg>
          )}
        </FaceChoice>
        <FaceChoice selected={!photoId && emoji === ""} onClick={() => icon("")} label={say(MILESTONES.guessFace)}>
          <span className="text-xl leading-none">{guessMilestoneFace(title)}</span>
        </FaceChoice>
        {MILESTONE_EMOJI_CHOICES.map((face) => (
          <FaceChoice key={face} selected={!photoId && emoji === face} onClick={() => icon(face)} label={face}>
            <span className="text-xl leading-none">{face}</span>
          </FaceChoice>
        ))}
      </div>
      <p aria-live="polite" className={`text-xs ${error ? "text-red-600" : "text-slate-500"}`}>
        {error ?? (busy ? say(PHOTOS.uploading) : say(MILESTONES.faceHint))}
      </p>
    </fieldset>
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
      className={`press-icon flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 text-slate-500 ${
        selected ? "border-[var(--accent)] accent-tint-bg" : "border-transparent bg-slate-50"
      }`}
    >
      {children}
    </button>
  );
}
