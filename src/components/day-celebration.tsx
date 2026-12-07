"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Celebration } from "@/components/celebration";
import { useSnackbar } from "@/components/snackbar";
import { cheer } from "@/lib/haptics";

/** Where this browser remembers the last day it celebrated, per home. */
const key = (homeId: string) => `homehub:day-done:${homeId}`;

/**
 * The moment the last of today's jobs is done: a long burst of confetti with marks falling
 * among it, a medal popping up mid-screen, a ring of light from the day's ring, a buzz and
 * one line in the snack — **once per day per phone**, however often the dashboard is drawn
 * afterwards. It is rendered whenever the day is full, and remembers in `localStorage`
 * which day it last played, so the press that finished the day (the dashboard redraws
 * with the ring full) gets it, and so does the first visit after somebody else finished
 * it on their phone; the tenth visit that evening does not.
 *
 * Remembered per home, because somebody in two homes finishing one has not finished the
 * other. Nothing is stored server-side: it is decoration, and a phone that never saw it
 * has lost nothing the ring does not already say.
 */
export function DayCelebration({
  homeId,
  today,
  message,
  title,
}: {
  homeId: string;
  today: string;
  message: string;
  /** The two or three words on the medal. */
  title: string;
}) {
  const [playing, setPlaying] = useState(false);
  const notify = useSnackbar();
  const stop = useCallback(() => setPlaying(false), []);

  useEffect(() => {
    try {
      if (localStorage.getItem(key(homeId)) === today) return;
      localStorage.setItem(key(homeId), today);
    } catch {
      // Private mode or storage full: celebrating every visit beats never.
    }
    setPlaying(true);
    cheer();
    notify(message);
  }, [homeId, today, message, notify]);

  if (!playing) return null;
  // Portalled to <body>: the ring hops with `scale` and the page arrives with a
  // transform, and a transformed ancestor would hold a fixed child inside its own box.
  return createPortal(
    <>
      <Celebration onDone={stop} big />
      {/* The day's medal: a large party popper and the words, popping up in the middle
          of the screen and gone again before the confetti has landed. Hidden from screen
          readers — the snack says the same thing in words. */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center"
      >
        <div className="animate-day-medal flex flex-col items-center gap-2 rounded-3xl bg-white/95 px-8 py-6 shadow-lg">
          <span className="text-6xl">🎉</span>
          <span className="font-display text-2xl text-[var(--accent-text)]">{title}</span>
        </div>
      </div>
    </>,
    document.body,
  );
}
