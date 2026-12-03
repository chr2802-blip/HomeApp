"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { holdHistoryEntry } from "@/components/modal";
import { useLanguage } from "@/components/language-provider";
import { lockScroll } from "@/lib/scroll-lock";
import { sayIn } from "@/lib/copy/say";
import { APP } from "@/lib/copy/app";
import { CHART_ZOOM_IN_MS, CHART_ZOOM_OUT_MS } from "@/lib/motion";
import { GROWTH } from "@/lib/copy/baby";

/**
 * A chart that opens across the whole screen when pressed. On a phone held upright the
 * open chart is turned on its side (`.chart-stage` in `globals.css`), because a chart is
 * read along its time axis and the long edge of the screen is the one that has room for
 * it; a phone already on its side, and a desktop, draw it the right way up.
 *
 * Its own overlay rather than a `Modal`, the way `PhotoViewer` is: a sheet's header and
 * padding are fixed to the upright screen. It holds a history entry and locks the scroll
 * the same way, so the back gesture closes it.
 *
 * `children` is the card as the page draws it; `zoomed` what the open view draws, which
 * defaults to the same and is the chart drawn to fill the screen where it has one. Both
 * may be server-rendered: they are only placed here.
 *
 * **A mark in the open chart carrying `data-tip` says what it is when pressed** — the
 * day, the time, the hours — on the line beside the title, and is lit (`data-tip-on`)
 * while it does. The text is written by whoever drew the mark, so a server-rendered
 * chart needs no script of its own; this listens once, on the whole view.
 *
 * **It grows out of the card it was opened from and shrinks back into it** (`grow`),
 * turning the quarter turn on the way where it is drawn turned. The stage's own resting
 * transform is read back from the stylesheet rather than written here a second time, so
 * the animation lands exactly where `.chart-stage` puts it.
 */
export function ChartZoom({
  title,
  children,
  zoomed,
  className = "",
}: {
  title: string;
  children: React.ReactNode;
  zoomed?: React.ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const say = sayIn(useLanguage());
  return (
    <>
      <div
        ref={card}
        className={`press-card relative cursor-zoom-in rounded-2xl ${className}`}
        onClick={() => setOpen(true)}
        data-chart-zoom={title}
      >
        {children}
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            setOpen(true);
          }}
          aria-label={say(GROWTH.fullScreen, { title })}
          className="press-icon absolute right-1.5 bottom-1.5 flex h-8 w-8 items-center justify-center rounded-full text-slate-400"
        >
          <ExpandIcon />
        </button>
      </div>
      {open && (
        <ZoomOverlay title={title} card={card} onClose={() => setOpen(false)} closeLabel={say(APP.close)}>
          {zoomed ?? children}
        </ZoomOverlay>
      )}
    </>
  );
}

/**
 * Plays the stage from the card's box to where the stylesheet rests it, or back. The
 * stage's transform origin is its top left, so the way in is a move to the card's corner
 * and a scale to its size, from upright; the way out is the same played backwards.
 */
function grow(stage: HTMLElement, backdrop: HTMLElement, from: DOMRect, direction: "in" | "out") {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
  const rest = getComputedStyle(stage).transform;
  const turned = rest !== "none";
  const root = getComputedStyle(document.documentElement);
  const start = {
    transform: `translate(${from.left - stage.offsetLeft}px, ${from.top - stage.offsetTop}px) scale(${from.width / stage.offsetWidth}, ${from.height / stage.offsetHeight})${turned ? " rotate(0deg)" : ""}`,
    borderRadius: "16px",
  };
  const end = {
    transform: `translate(0px, 0px) scale(1, 1)${turned ? " rotate(90deg)" : ""}`,
    borderRadius: "0px",
  };
  const timing = {
    duration: direction === "in" ? CHART_ZOOM_IN_MS : CHART_ZOOM_OUT_MS,
    easing: root.getPropertyValue(direction === "in" ? "--ease-sheet" : "--ease-leave").trim() || "ease",
  };
  const keyframes = direction === "in" ? [start, end] : [end, start];
  // The chart's own words come in once it is nearly full size: squeezed into the card's
  // shape on the way, they would read as a smear.
  const content = stage.querySelectorAll<HTMLElement>(":scope > *");
  const fade = direction === "in" ? [{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }];
  content.forEach((child) => child.animate(fade, { ...timing, fill: "forwards" }));
  backdrop.animate(direction === "in" ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }], { ...timing, fill: "forwards" });
  return stage.animate(keyframes, { ...timing, fill: "forwards" });
}

function ZoomOverlay({
  title,
  card,
  onClose,
  closeLabel,
  children,
}: {
  title: string;
  card: React.RefObject<HTMLDivElement | null>;
  onClose: () => void;
  closeLabel: string;
  children: React.ReactNode;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const closing = useRef(false);
  // Shrinks back into the card, then goes; a second press while it shrinks does nothing.
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    const stage = stageRef.current;
    const from = card.current?.getBoundingClientRect();
    const playing = stage && backdropRef.current && from ? grow(stage, backdropRef.current, from, "out") : null;
    if (playing) playing.onfinish = () => onClose();
    else onClose();
  };
  const onCloseRef = useRef(close);
  useEffect(() => {
    onCloseRef.current = close;
  });
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const from = card.current?.getBoundingClientRect();
    if (stage && backdropRef.current && from) grow(stage, backdropRef.current, from, "in");
  }, [card]);
  const [tip, setTip] = useState<string | null>(null);
  const lit = useRef<Element | null>(null);
  const press = (event: React.MouseEvent) => {
    const mark = (event.target as Element).closest("[data-tip]");
    lit.current?.removeAttribute("data-tip-on");
    // Pressing the lit mark again, or anywhere else, puts the line away.
    if (!mark || mark === lit.current) {
      lit.current = null;
      setTip(null);
      return;
    }
    mark.setAttribute("data-tip-on", "true");
    lit.current = mark;
    setTip(mark.getAttribute("data-tip"));
  };
  useEffect(() => holdHistoryEntry(() => onCloseRef.current()), []);
  useEffect(() => {
    const unlock = lockScroll();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      unlock();
    };
  }, []);

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[60]">
      <div ref={backdropRef} aria-hidden className="absolute inset-0 bg-white" />
      <div ref={stageRef} className="chart-stage flex flex-col overflow-hidden bg-white shadow-sm">
        <div className="flex shrink-0 items-center gap-3 px-4 pt-3 pb-1">
          <h2 className="font-display shrink-0 truncate text-lg text-slate-800">{title}</h2>
          <p
            aria-live="polite"
            data-chart-tip
            className={`min-w-0 flex-1 truncate rounded-full px-3 py-1 text-sm font-semibold tabular-nums text-slate-800 ${tip ? "bg-[var(--band)]" : ""}`}
          >
            {tip}
          </p>
          <button
            type="button"
            onClick={close}
            aria-label={closeLabel}
            className="press-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500"
          >
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="chart-zoomed flex min-h-0 flex-1 flex-col overflow-auto px-4 pb-3" onClick={press}>
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function ExpandIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
