"use client";

import { useRef, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { AiOverlay, type AiWait } from "@/components/ai-overlay";
import { PhotoError, preparePhoto } from "@/lib/downscale";
import { sayIn } from "@/lib/copy/say";
import { KNIT_STASH } from "@/lib/copy/knitting";
import type { YarnLabelResponse } from "@/app/api/yarn-label/route";
import type { YarnLabel } from "@/lib/yarn-label";

/** The typical wait for a band to be read, for `AiOverlay`'s pacing — not a ceiling. */
const SCAN_SECONDS = 6;

/** The form fields a band fills, by their `name`. */
const FIELDS = ["name", "color", "batch", "gramsPerSkein", "metersPerSkein"] as const satisfies readonly (keyof YarnLabel)[];

/**
 * "Scan the band": the phone's camera, a picture of the yarn's band, and the fields of the
 * form this sits in filled from what was read — the yarn, its colour, its dye lot and,
 * where the form has them, a skein's weight and length. It fills the form it finds itself
 * in by field name, so the stash's sheet and a project's yarn sheet share it, and it
 * fills only what the band said: a field the band left blank keeps what was typed.
 */
export function YarnLabelScan() {
  const language = useLanguage();
  const say = sayIn(language);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  const wait: AiWait = {
    title: say(KNIT_STASH.scanTitle),
    detail: say(KNIT_STASH.scanDetail),
    stages: [say(KNIT_STASH.scanStageLook), say(KNIT_STASH.scanStageRead), say(KNIT_STASH.scanStageFill)],
    expectedSeconds: SCAN_SECONDS,
  };

  function fill(label: YarnLabel) {
    const form = input.current?.closest("form");
    if (!form) return;
    for (const field of FIELDS) {
      const value = label[field];
      const element = form.elements.namedItem(field);
      if (value === null || !(element instanceof HTMLInputElement)) continue;
      element.value = String(value);
    }
  }

  async function scan(file: File) {
    setMessage(null);
    setBusy(true);
    try {
      const photo = await preparePhoto(file, language);
      const response = await fetch("/api/yarn-label", { method: "POST", body: photo.full });
      const answer = (await response.json()) as YarnLabelResponse;
      if (answer.ok) {
        fill(answer.label);
        setMessage({ text: say(KNIT_STASH.scanFilled), error: false });
      } else if (answer.reason === "not-label" || answer.reason === "not-image") {
        setMessage({ text: say(KNIT_STASH.scanNotLabel), error: true });
      } else if (answer.reason === "over-limit") {
        setMessage({ text: say(KNIT_STASH.scanOverLimit), error: true });
      } else if (answer.reason === "too-many") {
        setMessage({ text: say(KNIT_STASH.scanTooMany, { minutes: answer.minutes ?? 15 }), error: true });
      } else {
        setMessage({ text: say(KNIT_STASH.scanFailed), error: true });
      }
    } catch (error) {
      setMessage({ text: error instanceof PhotoError ? error.message : say(KNIT_STASH.scanFailed), error: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div data-yarn-scan>
      <label className="press-button flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[color-mix(in_srgb,var(--accent)_45%,white)] bg-[color-mix(in_srgb,var(--accent)_8%,white)] px-4 text-sm font-medium text-[var(--accent-text)]">
        <span aria-hidden>📷</span>
        {say(KNIT_STASH.scan)}
        <input
          ref={input}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void scan(file);
          }}
        />
      </label>
      {message && (
        <p role={message.error ? "alert" : "status"} className={`mt-2 text-sm ${message.error ? "text-red-600" : "text-slate-600"}`}>
          {message.text}
        </p>
      )}
      <AiOverlay active={busy} wait={wait} />
    </div>
  );
}
