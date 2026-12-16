"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { lockScroll } from "@/lib/scroll-lock";
import { tick } from "@/lib/haptics";
import { useWakeLock } from "@/components/use-wake-lock";
import { useLanguage } from "@/components/language-provider";
import { sayIn } from "@/lib/copy/say";
import { KNIT_PATTERN } from "@/lib/copy/knitting";
import { MARK_BAND, ZOOM_LEVELS, canvasScale, readMark, stepMark } from "@/lib/knit-pattern";
import { downloadPattern } from "@/lib/knit-pattern-upload";
import { setKnitMark } from "@/app/actions/knit-patterns";

type Mark = { page: number; y: number };
type Size = { width: number; height: number };

/** Space between pages, and round the pattern, in CSS pixels. */
const GAP = 8;
/** How long the mark rests before it is sent: a run of presses is one save. */
const SAVE_AFTER_MS = 700;

const markKey = (projectId: string) => `knit-mark:${projectId}`;
const zoomKey = (patternId: string) => `knit-zoom:${patternId}`;

/**
 * The mark this phone moved and the server has not yet confirmed — a mark set with no
 * signal is not lost, and is sent again the next time the pattern is opened.
 */
function unsentMark(projectId: string): Mark | null {
  try {
    const raw = localStorage.getItem(markKey(projectId));
    if (!raw) return null;
    const kept = JSON.parse(raw) as Mark;
    return readMark(kept.page, kept.y) ?? null;
  } catch {
    return null;
  }
}

/**
 * A pattern's PDF, read at the needles: every page down the screen at the screen's width
 * or larger, and — when opened from a project — a band across the line the knitter has
 * got to. A tap on a line puts the band there; the arrows move it a line at a time, on to
 * the next page past the bottom. The band is the project's, kept on the server, so it is
 * where it was left on any phone.
 */
export function KnitPatternReader({
  patternId,
  partCount,
  title,
  subtitle,
  closeHref,
  projectId,
  mark: storedMark,
}: {
  patternId: string;
  partCount: number;
  title: string;
  subtitle?: string;
  closeHref: string;
  projectId?: string | null;
  mark?: Mark | null;
}) {
  const language = useLanguage();
  const say = sayIn(language);
  const [mounted, setMounted] = useState(false);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [sizes, setSizes] = useState<Size[]>([]);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(0);
  const [width, setWidth] = useState(0);
  const [mark, setMark] = useState<Mark | null>(storedMark ?? null);
  const [pageOnScreen, setPageOnScreen] = useState(1);
  const scroller = useRef<HTMLDivElement>(null);
  /** Where the middle of the screen was before a zoom, to put it back after. */
  const anchor = useRef<{ page: number; y: number; left: number } | null>(null);
  const landed = useRef(false);
  const saveTimer = useRef<number | undefined>(undefined);

  useWakeLock(true);
  useEffect(() => lockScroll(), []);
  useEffect(() => setMounted(true), []);

  // The zoom chosen for this pattern last time, and any mark still waiting to be sent.
  useEffect(() => {
    const kept = Number(localStorage.getItem(zoomKey(patternId)));
    if (Number.isInteger(kept) && kept > 0 && kept < ZOOM_LEVELS.length) setZoom(kept);
    if (projectId) {
      const unsent = unsentMark(projectId);
      if (unsent) setMark(unsent);
    }
  }, [patternId, projectId]);

  useEffect(() => {
    let cancelled = false;
    let task: { destroy: () => Promise<void> } | null = null;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        const data = await downloadPattern(patternId, partCount);
        if (cancelled) return;
        const loading = pdfjs.getDocument({ data });
        task = loading;
        const loaded = await loading.promise;
        const measured: Size[] = [];
        for (let n = 1; n <= loaded.numPages; n++) {
          const viewport = (await loaded.getPage(n)).getViewport({ scale: 1 });
          measured.push({ width: viewport.width, height: viewport.height });
        }
        if (cancelled) return;
        setSizes(measured);
        setDoc(loaded);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      // Ends the pattern's worker with it: a closed reader leaves no PDF in memory.
      void task?.destroy();
    };
  }, [patternId, partCount]);

  // The screen's width decides every page's: measured, and again when the phone turns.
  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const measure = () => setWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [mounted]);

  const pageWidth = Math.max(0, (width - 2 * GAP) * ZOOM_LEVELS[zoom]);
  const { heights, tops } = useMemo(() => {
    const heights = sizes.map((size) => (pageWidth * size.height) / size.width);
    const tops: number[] = [];
    heights.reduce((top, height, index) => {
      tops[index] = top;
      return top + height + GAP;
    }, GAP);
    return { heights, tops };
  }, [sizes, pageWidth]);

  /** Scrolls so that a point on a page sits at the middle of the screen. */
  const centre = useCallback(
    (page: number, y: number, x = 0.5, smooth = false) => {
      const element = scroller.current;
      if (!element || !heights[page - 1]) return;
      element.scrollTo({
        top: tops[page - 1] + y * heights[page - 1] - element.clientHeight / 2,
        left: GAP + x * pageWidth - element.clientWidth / 2,
        behavior: smooth ? "smooth" : "auto",
      });
    },
    [heights, tops, pageWidth],
  );

  // On arrival, the mark is put in the middle of the screen — that is what was opened for.
  useLayoutEffect(() => {
    if (landed.current || !pageWidth || heights.length === 0) return;
    landed.current = true;
    if (mark && mark.page <= heights.length) centre(mark.page, mark.y);
  }, [pageWidth, heights.length, mark, centre]);

  // After a zoom, the point that was in the middle of the screen is put back there.
  useLayoutEffect(() => {
    if (!anchor.current) return;
    centre(anchor.current.page, anchor.current.y);
    // Sideways, the left edge stays where it was: a pattern reads from the left, so a
    // zoom from the top of the page starts at the start of the lines, not their middle.
    if (scroller.current) scroller.current.scrollLeft = anchor.current.left * pageWidth;
    anchor.current = null;
  }, [zoom, centre, pageWidth]);

  /** The page and point at the middle of the screen. */
  const middle = () => {
    const element = scroller.current;
    if (!element || heights.length === 0) return { page: 1, y: 0, x: 0.5 };
    const at = element.scrollTop + element.clientHeight / 2;
    let page = heights.length;
    for (let index = 0; index < heights.length; index++) {
      if (at < tops[index] + heights[index] + GAP / 2) {
        page = index + 1;
        break;
      }
    }
    const y = Math.min(1, Math.max(0, (at - tops[page - 1]) / heights[page - 1]));
    const x = pageWidth ? (element.scrollLeft + element.clientWidth / 2 - GAP) / pageWidth : 0.5;
    return { page, y, x: Math.min(1, Math.max(0, x)) };
  };

  const changeZoom = (step: 1 | -1) => {
    const next = Math.min(ZOOM_LEVELS.length - 1, Math.max(0, zoom + step));
    if (next === zoom) return;
    const { page, y } = middle();
    anchor.current = { page, y, left: pageWidth ? (scroller.current?.scrollLeft ?? 0) / pageWidth : 0 };
    setZoom(next);
    localStorage.setItem(zoomKey(patternId), String(next));
  };

  const moveMark = (next: Mark) => {
    setMark(next);
    if (!projectId) return;
    localStorage.setItem(markKey(projectId), JSON.stringify(next));
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(async () => {
      const kept = await setKnitMark(projectId, next.page, next.y).catch(() => false);
      // Only the mark that was sent is forgotten: one moved meanwhile is still waiting.
      if (kept && localStorage.getItem(markKey(projectId)) === JSON.stringify(next)) {
        localStorage.removeItem(markKey(projectId));
      }
    }, SAVE_AFTER_MS);
  };

  // A mark stepped off the screen brings the screen with it.
  const step = (direction: 1 | -1) => {
    if (!mark) return;
    tick();
    const next = stepMark(mark, direction, heights.length);
    moveMark(next);
    const element = scroller.current;
    if (!element) return;
    const top = tops[next.page - 1] + next.y * heights[next.page - 1];
    const margin = element.clientHeight * 0.2;
    if (top < element.scrollTop + margin || top > element.scrollTop + element.clientHeight - margin) {
      centre(next.page, next.y, middle().x, true);
    }
  };

  const markable = Boolean(projectId);

  if (!mounted) return null;
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex flex-col bg-[var(--page)]"
      data-knit-reader
    >
      <header className="shrink-0 border-b border-[var(--accent-line)] bg-[var(--band)] pt-[env(safe-area-inset-top)]">
        <div className="flex items-center gap-3 px-[max(1rem,env(safe-area-inset-left))] py-2.5 pr-[max(1rem,env(safe-area-inset-right))]">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{title}</p>
            <p className="truncate text-xs text-slate-500">
              {sizes.length > 0
                ? [subtitle, say(KNIT_PATTERN.pageOf, { page: pageOnScreen, count: sizes.length })]
                    .filter(Boolean)
                    .join(" · ")
                : subtitle}
            </p>
          </div>
          <Link
            href={closeHref}
            replace
            aria-label={say(KNIT_PATTERN.close)}
            className="press-icon shrink-0 rounded-lg p-2 text-slate-400 hover:bg-slate-200 hover:text-slate-900"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
            </svg>
          </Link>
        </div>
      </header>

      <div
        ref={scroller}
        className="relative min-h-0 flex-1 overflow-auto bg-slate-200/70 overscroll-contain"
        onScroll={() => setPageOnScreen(middle().page)}
      >
        {failed ? (
          <p className="p-6 text-center text-sm text-slate-600">{say(KNIT_PATTERN.unreadable)}</p>
        ) : !doc || !pageWidth ? (
          <p className="p-6 text-center text-sm text-slate-500" data-knit-loading>
            {say(KNIT_PATTERN.loading)}
          </p>
        ) : (
          <div className="relative" style={{ width: pageWidth + 2 * GAP, height: tops[sizes.length - 1] + heights[sizes.length - 1] + GAP }}>
            {sizes.map((size, index) => (
              <Page
                key={index}
                doc={doc}
                number={index + 1}
                size={size}
                top={tops[index]}
                width={pageWidth}
                height={heights[index]}
                scroller={scroller}
                mark={mark?.page === index + 1 ? mark.y : null}
                onPress={markable ? (y) => (tick(), moveMark({ page: index + 1, y })) : undefined}
              />
            ))}
          </div>
        )}
      </div>

      <footer className="flex shrink-0 items-center gap-2 border-t border-[var(--accent-line)] bg-[var(--band)] px-[max(0.75rem,env(safe-area-inset-left))] pt-2 pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-1">
          <BarButton label={say(KNIT_PATTERN.zoomOut)} onPress={() => changeZoom(-1)} disabled={zoom === 0}>
            <path d="M5 12h14" />
          </BarButton>
          <span className="w-10 text-center text-xs font-medium text-slate-500 tabular-nums" aria-hidden="true">
            {Math.round(ZOOM_LEVELS[zoom] * 100)}%
          </span>
          <BarButton label={say(KNIT_PATTERN.zoomIn)} onPress={() => changeZoom(1)} disabled={zoom === ZOOM_LEVELS.length - 1}>
            <path d="M5 12h14M12 5v14" />
          </BarButton>
        </div>
        <div className="min-w-0 flex-1" />
        {markable &&
          (mark ? (
            <div className="flex items-center gap-1">
              <BarButton label={say(KNIT_PATTERN.toMark)} onPress={() => centre(mark.page, mark.y, middle().x, true)}>
                <circle cx="12" cy="12" r="3.5" />
                <path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4" />
              </BarButton>
              <BarButton label={say(KNIT_PATTERN.markUp)} onPress={() => step(-1)} big>
                <path d="M6 15l6-6 6 6" />
              </BarButton>
              <BarButton label={say(KNIT_PATTERN.markDown)} onPress={() => step(1)} big>
                <path d="M6 9l6 6 6-6" />
              </BarButton>
            </div>
          ) : (
            <p className="text-right text-xs text-slate-500">{say(KNIT_PATTERN.markHint)}</p>
          ))}
      </footer>
    </div>,
    document.body,
  );
}

function BarButton({
  label,
  onPress,
  disabled,
  big,
  children,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  big?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onPress}
      disabled={disabled}
      className={`press-icon grid shrink-0 place-items-center rounded-xl disabled:opacity-35 ${
        big ? "h-12 w-12 bg-[var(--accent)] text-white" : "h-10 w-10 bg-white text-slate-700 ring-1 ring-slate-200"
      }`}
    >
      <svg viewBox="0 0 24 24" className={big ? "h-6 w-6" : "h-5 w-5"} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {children}
      </svg>
    </button>
  );
}

/**
 * One page: a box of the page's size at once, so the scroll is the right length before
 * anything is drawn, and a canvas drawn only while the page is near the screen — a
 * twenty-page pattern drawn whole at 3× would be more memory than a phone will give.
 */
function Page({
  doc,
  number,
  size,
  top,
  width,
  height,
  scroller,
  mark,
  onPress,
}: {
  doc: PDFDocumentProxy;
  number: number;
  size: Size;
  top: number;
  width: number;
  height: number;
  scroller: React.RefObject<HTMLDivElement | null>;
  mark: number | null;
  onPress?: (y: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      root: scroller.current,
      rootMargin: "100% 0px",
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [scroller]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    if (!near) {
      // Gives the memory back: a canvas keeps its pixels until it is made small.
      element.width = 0;
      element.height = 0;
      return;
    }
    let task: { cancel: () => void; promise: Promise<void> } | null = null;
    let cancelled = false;
    (async () => {
      const page = await doc.getPage(number);
      if (cancelled) return;
      const scale = canvasScale(width, height, window.devicePixelRatio || 1);
      const viewport = page.getViewport({ scale: (width / size.width) * scale });
      element.width = Math.floor(viewport.width);
      element.height = Math.floor(viewport.height);
      task = page.render({ canvas: element, viewport });
      await task.promise.catch(() => {});
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, number, near, width, height, size.width]);

  return (
    <div
      ref={box}
      data-knit-page={number}
      className="absolute overflow-hidden bg-white shadow-sm"
      style={{ top, left: GAP, width, height }}
      onClick={
        onPress
          ? (event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              onPress(Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)));
            }
          : undefined
      }
    >
      <canvas ref={canvas} className="block h-full w-full" aria-hidden="true" />
      {mark !== null && (
        <div
          data-knit-mark
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 border-l-[5px] border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_18%,transparent)] mix-blend-multiply transition-[top] duration-(--dur-quick) ease-(--ease-arrive)"
          style={{ top: (mark - MARK_BAND / 2) * height, height: MARK_BAND * height }}
        />
      )}
    </div>
  );
}
