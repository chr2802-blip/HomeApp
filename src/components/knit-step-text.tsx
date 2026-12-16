"use client";

import { useMemo, useState } from "react";
import { splitAbbreviations, type GlossEntry } from "@/lib/knit-glossary";

/**
 * A step's text with every abbreviation it uses pressable: a press says what it means
 * on the line under the text, and a second press (or another abbreviation) moves on.
 * The text itself is never rewritten — it stays the pattern's own, in its own words.
 */
export function KnitStepText({
  text,
  glossary,
  className = "",
  explainClassName = "",
}: {
  text: string;
  glossary: readonly GlossEntry[];
  className?: string;
  explainClassName?: string;
}) {
  const segments = useMemo(() => splitAbbreviations(text, glossary), [text, glossary]);
  const [shown, setShown] = useState<GlossEntry | null>(null);
  return (
    <>
      <p className={`whitespace-pre-line ${className}`} data-knit-step-text>
        {segments.map((segment, index) =>
          segment.entry ? (
            <button
              key={index}
              type="button"
              data-knit-abbr={segment.entry.short}
              aria-expanded={shown?.short === segment.entry.short}
              onClick={() => setShown(shown?.short === segment.entry!.short ? null : segment.entry!)}
              className={`press-text inline -mx-0.5 px-0.5 underline decoration-dotted decoration-1 underline-offset-4 ${
                shown?.short === segment.entry.short ? "text-[var(--accent-text)] decoration-[var(--accent)]" : "decoration-slate-400"
              }`}
            >
              {segment.text}
            </button>
          ) : (
            <span key={index}>{segment.text}</span>
          ),
        )}
      </p>
      {shown && (
        <p
          role="status"
          data-knit-abbr-meaning
          className={`mt-2 rounded-lg bg-[color-mix(in_srgb,var(--accent)_8%,white)] px-3 py-2 text-sm text-slate-700 ${explainClassName}`}
        >
          <span className="font-semibold">{shown.short}</span> — {shown.meaning}
        </p>
      )}
    </>
  );
}
