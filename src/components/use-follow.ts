"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { followBabySignal } from "@/components/list-signal";

/** How often the baby log asks again with no Realtime channel to tell it of a change. */
export const BABY_FOLLOW_MS = 10_000;

/** How often it still asks while the channel is joined: Broadcast is at most once. */
export const BABY_LIVE_FOLLOW_MS = 30_000;

/**
 * A page drawn longer ago than this, arriving on screen, is a copy out of the router's
 * cache (a prefetch, or a page visited a while back) and is asked for again at once.
 */
export const STALE_ON_ARRIVAL_MS = 5_000;

/**
 * Keeps the baby log — and the dashboard's baby tiles — up to date with what the other
 * parent's phone does, and with what a tile on the dashboard did a moment ago.
 *
 * A baby action announces itself on the home's Realtime channel (`announceBabyChanged`),
 * and hearing it redraws at once. Underneath, the page still asks every
 * `BABY_FOLLOW_MS` (every `BABY_LIVE_FOLLOW_MS` while the channel is joined), and the
 * moment it comes back into view. And a page arriving with `drawnAt` more than
 * `STALE_ON_ARRIVAL_MS` old came out of the router's cache rather than the server, so it
 * is asked for again straight away — a sleep stopped on the dashboard must not be shown
 * running on `/baby` for the next half minute.
 *
 * `on` false asks nothing: the dashboard follows only while one of its tiles is a baby
 * timer.
 */
export function useFollow(on = true, drawnAt?: number) {
  const router = useRouter();
  const arrived = useRef(false);

  useEffect(() => {
    if (!on || arrived.current) return;
    arrived.current = true;
    if (drawnAt !== undefined && Date.now() - drawnAt > STALE_ON_ARRIVAL_MS) router.refresh();
  }, [router, on, drawnAt]);

  useEffect(() => {
    if (!on) return;
    let live = false;
    let lastAsked = Date.now();
    const ask = () => {
      if (document.visibilityState !== "visible") return;
      lastAsked = Date.now();
      router.refresh();
    };
    const timer = setInterval(() => {
      if (Date.now() - lastAsked < (live ? BABY_LIVE_FOLLOW_MS : BABY_FOLLOW_MS)) return;
      ask();
    }, 1_000);
    let joinedOnce = false;
    const leaveSignal = followBabySignal(
      () => {
        // Joining nudges once to catch up; on the first join the page is already fresh.
        if (!joinedOnce) {
          joinedOnce = true;
          return;
        }
        ask();
      },
      (joined) => {
        live = joined;
      },
    );
    document.addEventListener("visibilitychange", ask);
    return () => {
      clearInterval(timer);
      leaveSignal();
      document.removeEventListener("visibilitychange", ask);
    };
  }, [router, on]);
}
