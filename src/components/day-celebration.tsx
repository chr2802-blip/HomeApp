"use client";

import { useCallback, useEffect, useState } from "react";
import { Celebration } from "@/components/celebration";
import { useSnackbar } from "@/components/snackbar";
import { cheer } from "@/lib/haptics";

/** Where this browser remembers the last day it celebrated, per home. */
const key = (homeId: string) => `homehub:day-done:${homeId}`;

/**
 * The moment the last of today's jobs is done: confetti over the screen, a buzz, and one
 * line in the snack — **once per day per phone**, however often the dashboard is drawn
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
}: {
  homeId: string;
  today: string;
  message: string;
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

  return playing ? <Celebration onDone={stop} /> : null;
}
