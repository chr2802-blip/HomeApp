"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Modal } from "@/components/modal";
import { useLanguage } from "@/components/language-provider";
import { sayIn } from "@/lib/copy/say";
import { APP } from "@/lib/copy/app";

/**
 * The three dots that hold what is done *to* a thing rather than *with* it — editing
 * it, deleting it.
 *
 * Those two belong together and neither is wanted often, so they sit behind one button
 * instead of spending a row of every card on them. Keeping them off the face of a card
 * also means the card itself can stay a single target: on a phone a row carrying a
 * Delete button beside a link is a row where Delete gets hit.
 *
 * **What they open is a drawer** (`Modal`'s `size="drawer"`), headed by the thing's own
 * name, by the household's choice (2026-12-07): rows a thumb can hit at the bottom of the
 * screen, rather than a small panel pinned beside the dots. Being a `Modal`, it closes
 * on back like every other sheet, and an entry that opens a sheet of its own (Edit)
 * hands the history entry straight over — the drawer's pop takes the new sheet's entry
 * off and is swallowed, which leaves exactly one entry standing for whichever is open.
 */

const CloseMenu = createContext<() => void>(() => {});

export function ContextMenu({
  label,
  trigger,
  triggerLabel,
  className = "",
  children,
}: {
  /**
   * What this menu is called. The three dots have no words of their own, so they are
   * announced as "Actions for " and this — the list's title, the task's. It also heads
   * the drawer. A menu with a face of its own is announced as what its face says.
   */
  label: string;
  /**
   * What the button shows, for the one menu that is not the three dots: "Add to list"
   * on a recipe opens a menu rather than a sheet, because what it needs is a choice
   * from a short list and nothing else. Such a button says what it is in words, so it
   * is left to name itself rather than being given a label that disagrees. A menu given
   * its own face styles it too — the dots' padding and colours belong to the dots.
   */
  trigger?: React.ReactNode;
  /**
   * An explicit name for the trigger button, for a `trigger` whose own visible words
   * would not say which row it belongs to. Left out, a `trigger` names itself from its
   * own visible content, the way "Add to list" does.
   */
  triggerLabel?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const say = sayIn(useLanguage());

  // Hydration leaves no mark of its own: the trigger's markup is identical before and
  // after React attaches its listeners, so a press in between does nothing and looks
  // like nothing. This says when the button is really a menu button — the browser tests
  // wait on it rather than guessing.
  useEffect(() => setReady(true), []);

  const close = useCallback(() => setOpen(false), []);

  // The first entry takes focus once the drawer is there, so the menu can be worked
  // from the keyboard the way it was opened.
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() =>
      menuRef.current?.querySelector<HTMLElement>("[role='menuitem']")?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(frame);
  }, [open]);

  return (
    <>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        data-ready={ready ? "true" : undefined}
        aria-label={triggerLabel ?? (trigger ? undefined : say(APP.actionsFor, { name: label }))}
        onClick={() => setOpen(true)}
        className={
          trigger
            ? className
            : `press-icon shrink-0 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-900 ${className}`
        }
      >
        {trigger ?? (
          <svg viewBox="0 0 20 20" className="h-5 w-5" fill="currentColor" aria-hidden="true">
            <circle cx="10" cy="4" r="1.6" />
            <circle cx="10" cy="10" r="1.6" />
            <circle cx="10" cy="16" r="1.6" />
          </svg>
        )}
      </button>

      <Modal open={open} onClose={close} title={label} size="drawer">
        <div
          ref={menuRef}
          role="menu"
          aria-label={trigger ? label : say(APP.actionsFor, { name: label })}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-2"
        >
          <CloseMenu.Provider value={close}>{children}</CloseMenu.Provider>
        </div>
      </Modal>
    </>
  );
}

const ICONS = {
  pencil: "M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17v3z",
  bin: "M5 7h14M9 7V5h6v2M7 7l1 12h8l1-12",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7.5V12l3 2",
  check: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M8 12.5l2.7 2.7L16 9.8",
  copy: "M9 9h10v10H9zM5 15V5h10",
  basket: "M5 10h14l-1.5 9a1.5 1.5 0 0 1-1.5 1.25H8A1.5 1.5 0 0 1 6.5 19L5 10ZM9 10 11 4M15 10l-2-6M3 10h18M10 14v3M14 14v3",
  heart: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z",
  cart: "M3 4h2l2.2 10.4a1.5 1.5 0 0 0 1.5 1.1h8.6a1.5 1.5 0 0 0 1.5-1.1L20.5 8H6.2M10 20h.01M17 20h.01",
  share: "M12 15V4M8 7.5L12 3.5l4 4M6 11.5v8h12v-8",
  star: "M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z",
} as const;

/**
 * One entry. It closes the menu before doing its work, so whatever it opens — a sheet,
 * a confirmation — is the only thing on screen once it arrives.
 */
export function MenuItem({
  onSelect,
  icon,
  tone = "default",
  children,
}: {
  onSelect: () => void;
  icon?: keyof typeof ICONS;
  tone?: "default" | "danger";
  children: React.ReactNode;
}) {
  const close = useContext(CloseMenu);

  return (
    <button
      type="button"
      role="menuitem"
      onClick={() => {
        close();
        onSelect();
      }}
      className={`press-card flex w-full items-center gap-3 px-5 py-3.5 text-left text-base font-medium ${
        tone === "danger"
          ? "text-red-600 hover:bg-red-50"
          : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
      }`}
    >
      {icon && (
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5 shrink-0"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <path d={ICONS[icon]} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      {children}
    </button>
  );
}
