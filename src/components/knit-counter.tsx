"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { lockScroll } from "@/lib/scroll-lock";
import { cheer, tick } from "@/lib/haptics";
import { useWakeLock } from "@/components/use-wake-lock";
import { useLanguage } from "@/components/language-provider";
import { sayIn } from "@/lib/copy/say";
import { APP } from "@/lib/copy/app";
import { clampCount, pressedLabel } from "@/lib/knitting";
import { Modal, ModalBody } from "@/components/modal";
import { KnitStepText } from "@/components/knit-step-text";
import type { GlossEntry } from "@/lib/knit-glossary";
import { setKnitCount } from "@/app/actions/knitting";
import { setKnitStep } from "@/app/actions/knit-patterns";
import { KNIT, KNIT_PATTERN } from "@/lib/copy/knitting";

type LogEntry = { count: number; at: number };
type Counter = { id: string; name: string; count: number; target: number | null; updatedAt: number; log: LogEntry[] };

/** How long to wait before trying a count again that did not reach the server. */
const RETRY_MS = 4000;

const storageKey = (id: string) => `knit-count:${id}`;

/**
 * The count this phone last showed, kept beside the server's: a count that did not
 * reach the server (no signal, the app put away mid-send) is not lost, and wins over the
 * server's when it was written later.
 */
function keptPress(counter: Counter): LogEntry | null {
  try {
    const raw = localStorage.getItem(storageKey(counter.id));
    if (!raw) return null;
    const kept = JSON.parse(raw) as LogEntry;
    return kept.at > counter.updatedAt && clampCount(kept.count) !== counter.count
      ? { count: clampCount(kept.count), at: kept.at }
      : null;
  } catch {
    return null;
  }
}

/**
 * The counting screen: the whole lower part is one button, so a row is counted by
 * touching the screen anywhere there with knitting still in both hands. The number is
 * the counter's own, stored, so it is the same on every device; each press sends the
 * number to land on, never "one more", and a send that fails is tried again.
 */
export function KnitCounterScreen({
  projectName,
  closeHref,
  counters,
  activeId,
  step,
}: {
  projectName: string;
  closeHref: string;
  counters: Counter[];
  activeId: string;
  /**
   * The pattern step the active counter counts for, filled in for the project's size, and
   * — when it is the step the knitter is on and one follows — how to move on to the next.
   */
  step?: { text: string; projectId: string; index: number; canGoOn: boolean; note?: string | null; glossary?: GlossEntry[] } | null;
}) {
  const language = useLanguage();
  const say = sayIn(language);
  const counter = counters.find((one) => one.id === activeId) ?? counters[0];
  const [mounted, setMounted] = useState(false);
  const [count, setCount] = useState(counter.count);
  const [unsaved, setUnsaved] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [bump, setBump] = useState(0);
  // Newest first: what the server had when the screen opened, then every press since.
  const [log, setLog] = useState<LogEntry[]>(counter.log);
  const [showLog, setShowLog] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const router = useRouter();
  const [goingOn, setGoingOn] = useState(false);
  // Presses not yet written, oldest first. Each is sent on its own, so the stored log
  // has every press and not only the last of a quick run.
  const queue = useRef<LogEntry[]>([]);
  const shown = useRef(counter.count);
  const sending = useRef(false);
  const retry = useRef<ReturnType<typeof setTimeout> | null>(null);

  useWakeLock(true);
  useEffect(() => lockScroll(), []);

  const flush = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    try {
      while (queue.current.length > 0) {
        const press = queue.current[0];
        const ok = await setKnitCount(counter.id, press.count, press.at).catch(() => false);
        if (!ok) throw new Error("not saved");
        queue.current.shift();
      }
      setUnsaved(false);
    } catch {
      setUnsaved(true);
      if (retry.current) clearTimeout(retry.current);
      retry.current = setTimeout(() => void flush(), RETRY_MS);
    } finally {
      sending.current = false;
    }
  }, [counter.id]);

  // Read once, when the screen opens: a send refreshes the page under it, and a count
  // arriving back from the server must not overwrite presses made since it was sent.
  // Switching counter is a fresh screen (`key`), so it is read again then.
  const opened = useRef(counter);
  useEffect(() => {
    setMounted(true);
    const kept = keptPress(opened.current);
    if (kept) {
      queue.current.push(kept);
      shown.current = kept.count;
      setCount(kept.count);
      setLog((entries) => [kept, ...entries]);
      void flush();
    }
    return () => {
      if (retry.current) clearTimeout(retry.current);
    };
  }, [flush]);

  // "Today 14:32" turns into "yesterday" past midnight on a screen left open.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  function land(next: number) {
    const value = clampCount(next);
    if (value === shown.current) return;
    const at = Date.now();
    shown.current = value;
    queue.current.push({ count: value, at });
    setCount(value);
    setNow(at);
    setLog((entries) => [{ count: value, at }, ...entries]);
    try {
      localStorage.setItem(storageKey(counter.id), JSON.stringify({ count: value, at: Date.now() }));
    } catch {
      // A private window with no storage still counts; only the backup is missing.
    }
    void flush();
  }

  function countUp() {
    const next = count + 1;
    if (counter.target && next === counter.target) cheer();
    else tick();
    setBump((value) => value + 1);
    land(next);
  }

  if (!mounted || typeof document === "undefined") return null;

  const reached = counter.target !== null && count >= counter.target;
  const share = counter.target ? Math.min(1, count / counter.target) : null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${projectName} · ${counter.name}`}
      data-ready="true"
      className="fixed inset-0 z-50 flex flex-col bg-[var(--page)] select-none"
    >
      <header className="shrink-0 border-b border-[var(--accent-line)] bg-[var(--band)] pt-[env(safe-area-inset-top)]">
        <div className="flex items-center gap-3 px-[max(1rem,env(safe-area-inset-left))] py-3 pr-[max(1rem,env(safe-area-inset-right))]">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{projectName}</p>
            <p className="truncate text-xs text-slate-500">{counter.name}</p>
          </div>
          <Link
            href={closeHref}
            replace
            aria-label={say(APP.close)}
            className="press-icon shrink-0 rounded-lg p-2 text-slate-400 hover:bg-slate-200 hover:text-slate-900"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
            </svg>
          </Link>
        </div>
        {counters.length > 1 && (
          <nav className="flex gap-2 overflow-x-auto px-[max(1rem,env(safe-area-inset-left))] pb-2.5" aria-label={say(KNIT.countersHeading)}>
            {counters.map((one) => (
              <Link
                key={one.id}
                href={`?c=${one.id}`}
                replace
                aria-current={one.id === counter.id ? "page" : undefined}
                className={`press-button shrink-0 rounded-full px-3 py-1.5 text-xs font-medium ${
                  one.id === counter.id ? "bg-[var(--accent)] text-white" : "bg-white text-slate-700 ring-1 ring-slate-200"
                }`}
              >
                {one.name}
              </Link>
            ))}
          </nav>
        )}
      </header>

      <div className="flex shrink-0 items-center justify-between gap-2 px-[max(1rem,env(safe-area-inset-left))] py-2 pr-[max(1rem,env(safe-area-inset-right))]">
        <button
          type="button"
          onClick={() => land(count - 1)}
          disabled={count === 0}
          className="press-button flex h-10 items-center gap-1.5 rounded-full bg-white px-4 text-sm font-medium text-slate-700 ring-1 ring-slate-200 disabled:opacity-40"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {say(KNIT.undo)}
        </button>
        {confirmingReset ? (
          <span className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmingReset(false)}
              className="press-button h-10 rounded-full px-3 text-sm text-slate-600"
            >
              {say(APP.cancel)}
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmingReset(false);
                land(0);
              }}
              className="press-button h-10 rounded-full bg-[var(--accent)] px-4 text-sm font-medium text-white"
            >
              {say(KNIT.resetYes)}
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmingReset(true)}
            disabled={count === 0}
            className="press-button h-10 rounded-full px-3 text-sm text-slate-600 disabled:opacity-40"
          >
            {say(KNIT.reset)}
          </button>
        )}
      </div>

      <div className="flex shrink-0 items-center justify-between gap-2 px-[max(1.25rem,env(safe-area-inset-left))] pb-2 pr-[max(1rem,env(safe-area-inset-right))]">
        <p className="min-w-0 truncate text-sm text-slate-600" data-knit-last>
          {log.length > 0
            ? say(KNIT.lastPressed, { when: pressedLabel(new Date(log[0].at), new Date(now), language) })
            : say(KNIT.neverPressed)}
        </p>
        <button
          type="button"
          onClick={() => setShowLog(true)}
          className="press-button flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-[var(--accent-text)]"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M12 7v5l3 2M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9z" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {say(KNIT.logTitle)}
        </button>
      </div>

      {step && (
        <div
          className="mx-[max(1rem,env(safe-area-inset-left))] mb-2 shrink-0 rounded-2xl bg-white px-4 py-3 ring-1 ring-slate-200"
          data-knit-counter-step
        >
          <div className="max-h-32 overflow-y-auto">
            <KnitStepText text={step.text} glossary={step.glossary ?? []} className="text-sm leading-snug text-slate-700" />
          </div>
          {step.note && (
            <p className="mt-1.5 max-h-16 overflow-y-auto text-sm whitespace-pre-line text-slate-600" data-knit-counter-note>
              📝 {step.note}
            </p>
          )}
          {reached && step.canGoOn && (
            <button
              type="button"
              disabled={goingOn}
              onClick={async () => {
                setGoingOn(true);
                await setKnitStep(step.projectId, step.index + 1);
                router.replace(closeHref);
              }}
              className="press-button mt-2 h-10 w-full rounded-full bg-[var(--accent)] px-4 text-sm font-medium text-white disabled:opacity-60"
            >
              {say(KNIT_PATTERN.onToNext)} →
            </button>
          )}
        </div>
      )}

      <Modal open={showLog} onClose={() => setShowLog(false)} title={`${counter.name} · ${say(KNIT.logTitle)}`} size="drawer">
        <ModalBody>
          {log.length === 0 ? (
            <p className="text-sm text-slate-500">{say(KNIT.logEmpty)}</p>
          ) : (
            <ol className="divide-y divide-slate-100" data-knit-log>
              {log.map((entry, index) => {
                const before = log[index + 1]?.count;
                const note =
                  entry.count === 0 && before !== undefined && before > 1
                    ? say(KNIT.logReset)
                    : before !== undefined && entry.count < before
                      ? say(KNIT.logBack)
                      : null;
                return (
                  <li key={`${entry.at}-${index}`} className="flex items-baseline justify-between gap-3 py-2">
                    <span className="font-semibold tabular-nums">
                      {entry.count}
                      {note && <span className="ml-2 text-xs font-normal text-slate-500">{note}</span>}
                    </span>
                    <span className="text-sm text-slate-500">{pressedLabel(new Date(entry.at), new Date(now), language)}</span>
                  </li>
                );
              })}
            </ol>
          )}
        </ModalBody>
      </Modal>

      <button
        type="button"
        onClick={countUp}
        aria-label={say(KNIT.countUp)}
        data-knit-tap
        className="relative mx-[max(1rem,env(safe-area-inset-left))] mb-[max(1rem,env(safe-area-inset-bottom))] flex flex-1 touch-manipulation flex-col items-center justify-center overflow-hidden rounded-3xl bg-[var(--accent)] text-white press-card"
      >
        {share !== null && (
          <span
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 bg-white/10 transition-[height] duration-(--dur-quick)"
            style={{ height: `${share * 100}%` }}
          />
        )}
        <span key={bump} className="relative animate-knit-bump text-[9rem] leading-none font-semibold tabular-nums" aria-live="polite">
          {count}
        </span>
        {counter.target !== null && (
          <span className="relative mt-2 text-2xl font-medium opacity-90">
            {reached ? say(KNIT.reached, { target: counter.target }) : say(KNIT.countOfTarget, { count, target: counter.target })}
          </span>
        )}
        <span className="relative mt-6 text-sm opacity-75">{say(KNIT.tapToCount)}</span>
        {unsaved && <span className="relative mt-2 text-xs opacity-75">{say(KNIT.notSaved)}</span>}
      </button>
    </div>,
    document.body,
  );
}
