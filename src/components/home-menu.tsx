"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { HomeTheme } from "@prisma/client";
import { switchHome } from "@/app/actions/admin";
import { PhotoAvatar } from "./photo";
import { HomeDot } from "./home-dot";
import { LogoutButton } from "./logout-button";
import { holdHistoryEntry } from "./modal";
import { useModules } from "./modules-provider";
import { useLanguage } from "./language-provider";
import { sayIn } from "@/lib/copy/say";
import { APP } from "@/lib/copy/app";
import { lockScroll } from "@/lib/scroll-lock";
import { SHEET_EXIT_MS } from "@/lib/motion";

export type HomeOption = {
  id: string;
  name: string;
  photoId: string | null;
  theme: HomeTheme;
};

/**
 * The household's own picture and name at the left of the header, and the way home: a
 * press on it goes to the dashboard, the way a site's logo goes to its front page. What
 * used to open from here — the pantry, settings, profile, the other homes — is behind
 * `HomeMenu` at the other end of the bar.
 */
export function HomeLink({ label, photoId }: { label: string; photoId: string | null }) {
  return (
    <Link
      href="/dashboard"
      className="press-button flex min-h-8 min-w-0 items-center gap-1.5 rounded-lg text-lg font-semibold tracking-tight text-[var(--accent-text)]"
    >
      {/* The household's own picture. A home without one simply has no avatar rather
          than a placeholder standing in for it. */}
      <PhotoAvatar photoId={photoId} alt="" className="h-7 w-7 ring-2 ring-[var(--accent-line)]" />
      <span className="font-display truncate">{label}</span>
    </Link>
  );
}

/**
 * Everything that is about this home and you rather than about the lists: its pantry,
 * its settings, your profile, the way into the other homes you belong to, and logging
 * out. A button of three lines at the right of the header opens it as a panel sliding
 * in from that edge.
 *
 * It holds a history entry and the scroll lock the way a sheet does (`holdHistoryEntry`,
 * `lockScroll`), so a phone's back closes it and the page under it stays put. It is
 * portalled to `<body>`: the header moves with the scroll (`ScrollBars`), and a moved
 * ancestor would trap a fixed panel inside its own box.
 */
export function HomeMenu({
  homes,
  currentId,
  label,
  userName,
  canAdminister,
  showAdmin = false,
}: {
  homes: HomeOption[];
  /** Null while a super admin is looking at a home they are not a member of. */
  currentId: string | null;
  /** The home's name, which the button is named after. */
  label: string;
  /** Who is signed in, at the head of the panel. */
  userName: string;
  /** Whether the home on screen is theirs to run — Settings appears only then. */
  canAdminister: boolean;
  /** The super admin's way to the installation (`/admin`), which is no household's tab. */
  showAdmin?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [ready, setReady] = useState(false);
  const say = sayIn(useLanguage());
  const modules = useModules();

  // Hydration leaves no mark of its own, so this is the mark: the trigger says when it
  // can really open, and the browser tests wait on it instead of guessing.
  useEffect(() => setReady(true), []);

  // Mounted for as long as the exit takes after `open` goes false.
  useEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    const timer = setTimeout(() => setMounted(false), SHEET_EXIT_MS);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const release = holdHistoryEntry(close);
    const unlock = lockScroll();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      unlock();
      release();
    };
  }, [open]);

  const close = () => setOpen(false);
  const entry =
    "press-card flex w-full items-center gap-3 px-5 py-3 text-left text-base font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900";

  return (
    <>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={say(APP.homeMenu.ariaLabel, { name: label })}
        data-ready={ready ? "true" : undefined}
        onClick={() => setOpen(true)}
        className="press-icon -mr-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--accent-text)] hover:bg-slate-900/5"
      >
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
        </svg>
      </button>

      {mounted &&
        typeof document !== "undefined" &&
        createPortal(
          <div aria-hidden={!open || undefined} className="fixed inset-0 z-50">
            <div
              aria-hidden
              onClick={close}
              className={`absolute inset-0 bg-slate-900/50 backdrop-blur-[3px] ${
                open ? "animate-backdrop-in" : "animate-backdrop-out"
              }`}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label={say(APP.homeMenu.menuLabel)}
              className={`absolute inset-y-0 right-0 flex w-[min(20rem,85vw)] flex-col bg-white pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] shadow-2xl ${
                open ? "animate-side-in" : "animate-side-out"
              }`}
            >
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <div className="min-w-0">
                  <p className="font-display truncate text-xl">{label}</p>
                  <p className="truncate text-sm text-slate-500">{userName}</p>
                </div>
                <button
                  type="button"
                  onClick={close}
                  aria-label={say(APP.close)}
                  className="press-icon -mr-1 shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900"
                >
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
                  </svg>
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                <div role="menu" aria-label={say(APP.homeMenu.menuLabel)} className="py-2">
                  {/* First, and drawn for everybody: the pantry is this household's
                      cupboard rather than its configuration, and the person who finds the
                      rice jar empty is not necessarily the person who runs the house. */}
                  {modules.includes("pantry") && (
                    <Link href="/pantry" role="menuitem" onClick={close} className={entry}>
                      {say(APP.homeMenu.pantry)}
                    </Link>
                  )}
                  {canAdminister && (
                    <Link href="/settings" role="menuitem" onClick={close} className={entry}>
                      {say(APP.homeMenu.settings)}
                    </Link>
                  )}
                  <Link href="/profile" role="menuitem" onClick={close} className={entry}>
                    {say(APP.homeMenu.profile)}
                  </Link>
                  {/* The installation rather than this home, so it is the last of them. */}
                  {showAdmin && (
                    <Link href="/admin" role="menuitem" onClick={close} className={entry}>
                      {say(APP.homeMenu.admin)}
                    </Link>
                  )}

                  {/* "Which home" is a different question from "what about this home",
                      and somebody with one home is never asked it. */}
                  {homes.length > 1 && (
                    <div className="mt-2 border-t border-slate-100 pt-2">
                      {homes.map((home) => (
                        <form key={home.id} action={switchHome}>
                          <input type="hidden" name="homeId" value={home.id} />
                          <button
                            type="submit"
                            role="menuitem"
                            aria-current={home.id === currentId ? "true" : undefined}
                            className={entry}
                          >
                            <PhotoAvatar photoId={home.photoId} alt="" className="h-6 w-6" />
                            {/* The colour the app will be wearing once this one is chosen. */}
                            <HomeDot theme={home.theme} />
                            <span className="truncate">{home.name}</span>
                            {home.id === currentId && (
                              <span className="ml-auto shrink-0 text-xs font-normal text-slate-400">
                                {say(APP.homeMenu.current)}
                              </span>
                            )}
                          </button>
                        </form>
                      ))}
                    </div>
                  )}

                  <Link
                    href="/homes"
                    role="menuitem"
                    onClick={close}
                    className={`${entry} mt-2 border-t border-slate-100 text-slate-500`}
                  >
                    {say(APP.homeMenu.allHomes)}
                  </Link>
                </div>
              </div>

              {/* Last, apart from the places to go: it is the one entry that ends
                  something rather than opening it. */}
              <div className="shrink-0 border-t border-slate-100 px-5 py-4">
                <LogoutButton
                  label={say(APP.logOut)}
                  className="min-h-10 w-full rounded-xl border border-slate-200 px-4 text-base font-medium text-slate-700 hover:bg-slate-100"
                />
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
