"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { holdHistoryEntry } from "@/components/modal";
import { useLanguage } from "@/components/language-provider";
import { lockScroll } from "@/lib/scroll-lock";
import { sayIn } from "@/lib/copy/say";
import { APP } from "@/lib/copy/app";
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
 * defaults to the same and is a taller drawing where the chart has one (the growth
 * charts). Both may be server-rendered: they are only placed here.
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
  const say = sayIn(useLanguage());
  return (
    <>
      <div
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
        <ZoomOverlay title={title} onClose={() => setOpen(false)} closeLabel={say(APP.close)}>
          {zoomed ?? children}
        </ZoomOverlay>
      )}
    </>
  );
}

function ZoomOverlay({
  title,
  onClose,
  closeLabel,
  children,
}: {
  title: string;
  onClose: () => void;
  closeLabel: string;
  children: React.ReactNode;
}) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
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
    <div role="dialog" aria-modal="true" aria-label={title} className="animate-backdrop-in fixed inset-0 z-[60] bg-white">
      <div className="chart-stage flex flex-col">
        <div className="flex shrink-0 items-center justify-between gap-3 px-4 pt-3 pb-1">
          <h2 className="font-display truncate text-lg text-slate-800">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="press-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500"
          >
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="chart-zoomed min-h-0 flex-1 overflow-auto px-4 pb-4">{children}</div>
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
