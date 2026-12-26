"use client";

import { startTransition, useEffect, useOptimistic, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { HomeLanguage } from "@prisma/client";
import { useModules } from "./modules-provider";
import { useLanguage } from "./language-provider";
import { Card } from "./ui";
import { Modal, ModalBody, ModalFooter } from "./modal";
import { useFormAction } from "./use-form-action";
import { addListItem } from "@/app/actions/lists";
import { readInZone } from "@/lib/time";
import { useLongPress } from "./use-long-press";
import { sayIn, type Phrase, type Say } from "@/lib/copy/say";
import { TILES } from "@/lib/copy/tiles";
import { clockWords, durationWords } from "@/lib/baby-words";
import { setDashboardTiles } from "@/app/actions/nav";
import { finishBreastFeed, pressBreastSide, pressSleepPause, resumeFeed, resumeSleep, toggleSleep } from "@/app/actions/baby";
import { RESUME_WITHIN_MS } from "@/lib/baby";
import { setKnitCount } from "@/app/actions/knitting";
import { useFollow } from "./use-follow";
import { CREATE_PARAM } from "./create-button";
import { BABY } from "@/lib/copy/baby";
import { COOK_PARAM } from "./pantry-cook";
import { RANDOM_RECIPE_PATH } from "@/lib/recipes";
import { APP } from "@/lib/copy/app";
import {
  listTile,
  setTile,
  TILE_KINDS,
  tileIsOn,
  TILE_FIELD,
  tileListId,
  type TileChoice,
  type TileKind,
  type TileSlot,
} from "@/lib/dashboard-tiles";

/** What the page knows about one tile, worked out on the server. */
export type TileView =
  | {
      kind: "sleep";
      baby: boolean;
      /** The running sleep, if any. */
      id: string | null;
      since: string | null;
      /** Seconds already banked as awake inside the running sleep. */
      awake: number;
      /** When the running sleep was paused, or null while it runs. */
      pausedAt: string | null;
      /** When the last sleep ended, while none runs — what "awake for" counts from. */
      awakeSince: string | null;
      /** A sleep stopped inside `RESUME_WITHIN_MS`, which the tile offers to carry on. */
      resumable: { id: string; startedAt: string; endedAt: string; awake: number } | null;
    }
  | {
      kind: "feed";
      baby: boolean;
      id: string | null;
      /** Seconds already banked on both sides — the clock a paused feed stands at. */
      fed: number;
      /** When the side running now began, or null while paused or not begun. */
      runningSince: string | null;
      side: "LEFT" | "RIGHT" | null;
      /** When the last breast feed ended, while none is begun — what "ago" counts from. */
      lastAt: string | null;
      /** The side the last breast feed was on, running or not. */
      lastSide: "LEFT" | "RIGHT" | null;
      /** A breast feed finished inside `RESUME_WITHIN_MS`, which the tile offers to carry on. */
      resumable: { id: string; endedAt: string; fed: number } | null;
    }
  | { kind: "recipe" }
  | { kind: "random" }
  | { kind: "cook" }
  | { kind: "task" }
  /** How many of the next `days` days hold a plan. */
  | { kind: "plan"; planned: number; days: number }
  | {
      kind: "knit";
      /** The project knitted on last, of those not finished, or null with none on the needles. */
      project: { id: string; name: string } | null;
      /** Its counter counted on last, or null where it has none. */
      counter: { id: string; name: string; count: number; target: number | null } | null;
    }
  | { kind: "list"; id: string; title: string; face: string | null; open: number; total: number };

/** A list the chooser can offer. */
export type TileList = { id: string; title: string; face: string | null };

/**
 * The clock a tile reads — once a second while a timer runs, every half minute while it
 * counts the time since the last one (which is written in whole minutes), never otherwise.
 */
function useNow(running: boolean, counting = false): number {
  const [now, setNow] = useState(() => Date.now());
  const every = running ? 1000 : counting ? 30_000 : 0;
  useEffect(() => {
    setNow(Date.now());
    if (!every) return;
    const timer = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(timer);
  }, [every]);
  return now;
}

/**
 * The tile's frame, the same for every kind so the row reads as one: the glyph on the
 * home's tint and a label across the top, the number under it, and whatever can be done
 * pinned to the bottom edge — so three tiles of different kinds still line up.
 */
function Frame({
  glyph,
  label,
  live = false,
  children,
}: {
  glyph: ReactNode;
  label: string;
  live?: boolean;
  children?: ReactNode;
}) {
  return (
    <Card
      padded={false}
      className={`dash-tile flex h-full min-h-[104px] flex-col gap-1 px-2.5 pt-2.5 pb-2 transition ${
        live ? "border-[var(--accent)] ring-1 ring-[var(--accent)]" : ""
      }`}
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <span aria-hidden="true" className="dash-tile-glyph grid h-7 w-7 shrink-0 place-items-center rounded-lg text-sm">
          {glyph}
        </span>
        <span className="min-w-0 truncate text-xs font-semibold text-slate-700">{label}</span>
      </div>
      <div className="mt-auto flex min-w-0 flex-col">{children}</div>
    </Card>
  );
}

function Value({ children }: { children: ReactNode }) {
  return <p className="truncate text-xl leading-tight font-semibold tabular-nums">{children}</p>;
}

function Detail({ children }: { children: ReactNode }) {
  return <p className="truncate text-[11px] text-slate-500">{children}</p>;
}

function LinkTile({ href, prefetch, children }: { href: string; prefetch?: boolean; children: ReactNode }) {
  return (
    <Link href={href} prefetch={prefetch} className="press-card relative block h-full rounded-2xl">
      {children}
    </Link>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
      <rect x="3" y="2" width="3.5" height="12" rx="1" />
      <rect x="9.5" y="2" width="3.5" height="12" rx="1" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
      <path d="M4.5 2.6a1 1 0 0 1 1.5-.86l7.4 4.4a1 1 0 0 1 0 1.72L6 12.26a1 1 0 0 1-1.5-.86z" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
      <rect x="3" y="3" width="10" height="10" rx="1.5" />
    </svg>
  );
}

const TILE_PILL = "press-button grid h-8 min-w-0 flex-1 place-items-center truncate rounded-full border px-1 text-xs font-semibold";
const TILE_PLAIN = "border-slate-200 bg-white text-slate-700";
const TILE_STRONG = "border-[var(--accent)] bg-[var(--accent)] text-white disabled:opacity-60";

function SleepTile({ view, say, language }: { view: Extract<TileView, { kind: "sleep" }>; say: Say; language: HomeLanguage }) {
  const [state, show] = useOptimistic({
    id: view.id,
    since: view.since,
    awake: view.awake,
    pausedAt: view.pausedAt,
    awakeSince: view.awakeSince,
    resumable: view.resumable,
  });
  const { since, awakeSince, pausedAt } = state;
  const now = useNow(since !== null && pausedAt === null, awakeSince !== null);
  // Only inside the window, read against the tile's own clock so the offer goes when it ends.
  const resumable =
    !since && state.resumable && now - Date.parse(state.resumable.endedAt) <= RESUME_WITHIN_MS ? state.resumable : null;
  if (!view.baby) {
    return (
      <LinkTile href="/baby">
        <Frame glyph="💤" label={say(TILES.sleepLabel)}>
          <Detail>{say(TILES.noBaby)}</Detail>
        </Frame>
      </LinkTile>
    );
  }
  const start = () =>
    startTransition(async () => {
      show({ ...state, id: null, since: new Date().toISOString(), awake: 0, pausedAt: null, awakeSince: null, resumable: null });
      const form = new FormData();
      form.set("to", "asleep");
      await toggleSleep(form);
    });
  // The sleep just ended picked up again, the gap banked as awake inside it — `/baby`'s
  // "Carry on sleeping", one press from where the baby was put back down.
  const carryOn = (sleep: NonNullable<typeof resumable>) =>
    startTransition(async () => {
      const gap = Math.max(0, Math.floor((Date.now() - Date.parse(sleep.endedAt)) / 1000));
      show({ id: sleep.id, since: sleep.startedAt, awake: sleep.awake + gap, pausedAt: null, awakeSince: null, resumable: null });
      const form = new FormData();
      form.set("id", sleep.id);
      await resumeSleep(form);
    });
  if (since) {
    // Running, the tile is the feed tile's twin: pause or end. Paused, the clock stands
    // still and the first button carries on; ending a paused sleep ends it at the pause.
    const togglePause = () =>
      startTransition(async () => {
        if (!state.id) return;
        const at = Date.now();
        show(
          pausedAt
            ? { ...state, pausedAt: null, awake: state.awake + Math.max(0, Math.floor((at - Date.parse(pausedAt)) / 1000)) }
            : { ...state, pausedAt: new Date(at).toISOString() },
        );
        const form = new FormData();
        form.set("id", state.id);
        form.set("to", pausedAt ? "run" : "pause");
        await pressSleepPause(form);
      });
    const stop = () =>
      startTransition(async () => {
        show({ ...state, id: null, since: null, pausedAt: null, awakeSince: pausedAt ?? new Date().toISOString(), resumable: null });
        const form = new FormData();
        form.set("to", "awake");
        await toggleSleep(form);
      });
    const slept = Math.max(0, (pausedAt ? Date.parse(pausedAt) : now) - Date.parse(since) - state.awake * 1000);
    return (
      <Frame glyph="💤" label={say(pausedAt ? TILES.paused : TILES.sleeping)} live={!pausedAt}>
        <Link href="/baby" className="press-text block" data-tile-sleep={pausedAt ? "paused" : "running"}>
          <Value>{clockWords(slept)}</Value>
          <Detail>
            {pausedAt
              ? say(TILES.pausedSince, { time: readInZone(new Date(pausedAt), BABY.timePattern, language) })
              : say(TILES.sleptSince, { time: readInZone(new Date(since), BABY.timePattern, language) })}
          </Detail>
        </Link>
        <div className="mt-1 flex gap-1">
          <button
            type="button"
            onClick={togglePause}
            disabled={!state.id}
            data-tile-sleep-pause
            aria-label={say(pausedAt ? TILES.carryOn : TILES.pause)}
            className={`${TILE_PILL} ${TILE_PLAIN}`}
          >
            {pausedAt ? <PlayIcon /> : <PauseIcon />}
          </button>
          <button type="button" onClick={stop} data-tile-sleep-finish aria-label={say(TILES.finish)} className={`${TILE_PILL} ${TILE_STRONG}`}>
            <StopIcon />
          </button>
        </div>
      </Frame>
    );
  }
  if (resumable && awakeSince) {
    // Woken a moment ago, the tile asks which, as `/baby` does: carry the sleep on, or a new one.
    return (
      <Frame glyph="💤" label={say(TILES.sleepLabel)}>
        <Link href="/baby" className="press-text block" data-tile-sleep="resumable">
          <Value>{durationWords(now - Date.parse(awakeSince), language)}</Value>
          <Detail>{say(TILES.awake)}</Detail>
        </Link>
        <div className="mt-1 flex gap-1">
          <button
            type="button"
            onClick={() => carryOn(resumable)}
            data-tile-sleep-resume
            aria-label={say(BABY.continueSleep)}
            className={`${TILE_PILL} ${TILE_STRONG}`}
          >
            <PlayIcon />
          </button>
          <button type="button" onClick={start} data-tile-sleep-new aria-label={say(BABY.newSleep)} className={`${TILE_PILL} ${TILE_PLAIN}`}>
            {say(TILES.newOne)}
          </button>
        </div>
      </Frame>
    );
  }
  return (
    <button type="button" onClick={start} className="press-card relative block h-full w-full rounded-2xl text-left" data-tile-sleep="idle">
      {awakeSince ? (
        // Awake, the tile says for how long: the question a tired parent is asking.
        <Frame glyph="💤" label={say(TILES.sleepLabel)}>
          <Value>{durationWords(now - Date.parse(awakeSince), language)}</Value>
          <Detail>{say(TILES.awake)}</Detail>
        </Frame>
      ) : (
        <Frame glyph="💤" label={say(TILES.sleepLabel)}>
          <p className="truncate text-base leading-tight font-semibold text-[var(--accent-text)]">{say(TILES.start)}</p>
          <Detail>{say(TILES.sleepIdleHint)}</Detail>
        </Frame>
      )}
    </button>
  );
}

function FeedTile({ view, say, language }: { view: Extract<TileView, { kind: "feed" }>; say: Say; language: HomeLanguage }) {
  const [state, show] = useOptimistic({
    id: view.id,
    fed: view.fed,
    runningSince: view.runningSince,
    side: view.side,
    lastAt: view.lastAt,
    lastSide: view.lastSide,
    resumable: view.resumable,
  });
  // The clock is time actually fed: the banked seconds, plus the side running now. A
  // pause stops it, because a parent reading it wants to know how long the baby has fed.
  const begun = state.id !== null || state.side !== null;
  const now = useNow(state.runningSince !== null, !begun && state.lastAt !== null);
  const clock = state.fed * 1000 + (state.runningSince ? Math.max(0, now - Date.parse(state.runningSince)) : 0);
  const resumable =
    !begun && state.resumable && now - Date.parse(state.resumable.endedAt) <= RESUME_WITHIN_MS ? state.resumable : null;
  if (!view.baby) {
    return (
      <LinkTile href="/baby">
        <Frame glyph="🍼" label={say(TILES.feedIdle)}>
          <Detail>{say(TILES.noBaby)}</Detail>
        </Frame>
      </LinkTile>
    );
  }
  const press = (side: "LEFT" | "RIGHT") =>
    startTransition(async () => {
      const pausing = state.side === side;
      const at = Date.now();
      const banked = state.runningSince ? state.fed + Math.floor((at - Date.parse(state.runningSince)) / 1000) : state.fed;
      show({
        ...state,
        fed: banked,
        runningSince: pausing ? null : new Date(at).toISOString(),
        side: pausing ? null : side,
        lastSide: side,
        lastAt: null,
        resumable: null,
      });
      const form = new FormData();
      form.set("side", side);
      form.set("to", pausing ? "pause" : "run");
      await pressBreastSide(form);
    });
  // Finishing is the tile's own press, not a trip to /baby: a feed paused on the tile was
  // otherwise a feed nobody could end from where it was started.
  const finish = () =>
    startTransition(async () => {
      if (!state.id) return;
      show({ id: null, fed: 0, runningSince: null, side: null, lastAt: new Date().toISOString(), lastSide: state.lastSide, resumable: null });
      const form = new FormData();
      form.set("id", state.id);
      await finishBreastFeed(form);
    });
  // The feed just finished picked up again, paused with its sides kept — `/baby`'s "Carry
  // on". The tile then reads as any paused feed: its clock, and a side to go on with.
  const carryOn = (feed: NonNullable<typeof resumable>) =>
    startTransition(async () => {
      show({ ...state, id: feed.id, fed: feed.fed, runningSince: null, side: null, lastAt: null, resumable: null });
      const form = new FormData();
      form.set("id", feed.id);
      await resumeFeed(form);
    });
  const pill = "press-button h-8 min-w-0 flex-1 truncate rounded-full border px-1 text-xs font-semibold";
  const plain = "border-slate-200 bg-white text-slate-700";
  const label = state.side
    ? say(TILES.feedingOn, { side: say(state.side === "LEFT" ? TILES.leftShort : TILES.rightShort) })
    : begun
      ? say(TILES.paused)
      : say(TILES.feedIdle);
  // Running, the two buttons are what can be done to a feed under way: pause it or end it.
  // Paused (or not begun), they are the sides, because carrying on means choosing one; a
  // paused feed is ended from /baby, which the clock leads to. A feed finished a moment
  // ago puts "carry on" in front of them; a side pressed instead starts a new one.
  return (
    <Frame glyph="🍼" label={label} live={state.side !== null}>
      {begun ? (
        <Link href="/baby" className="press-text -my-1 block py-1" data-tile-feed-clock>
          <Value>{clockWords(clock)}</Value>
        </Link>
      ) : (
        // Not begun, the tile says how long since the last feed and which side it was on —
        // the two things asked before choosing a side.
        // A feed finished a moment ago puts "carry on" beside that, rather than as a third
        // button beside the sides: three in a row of a tile's width are under 32px each.
        (state.lastAt || resumable) && (
          <div data-tile-feed-since>
            {/* The button sits on the time's own line, so the line under it keeps the width. */}
            <div className="flex items-center gap-1">
              <div className="min-w-0 flex-1">{state.lastAt && <Value>{durationWords(now - Date.parse(state.lastAt), language)}</Value>}</div>
              {resumable && (
                <button
                  type="button"
                  onClick={() => carryOn(resumable)}
                  data-tile-feed-resume
                  aria-label={say(BABY.continueFeed)}
                  className="press-icon -my-1 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--accent)] text-white"
                >
                  <PlayIcon />
                </button>
              )}
            </div>
            {state.lastAt && (
              <Detail>
                {state.lastSide
                  ? say(TILES.feedAgoSide, { side: say(state.lastSide === "LEFT" ? TILES.leftShort : TILES.rightShort) })
                  : say(TILES.feedAgo)}
              </Detail>
            )}
          </div>
        )
      )}
      <div className="mt-1 flex gap-1">
        {state.side ? (
          <>
            <button
              type="button"
              onClick={() => press(state.side!)}
              data-tile-feed-pause
              aria-label={say(TILES.pause)}
              className={`${pill} ${plain} grid place-items-center`}
            >
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
                <rect x="3" y="2" width="3.5" height="12" rx="1" />
                <rect x="9.5" y="2" width="3.5" height="12" rx="1" />
              </svg>
            </button>
            <button
              type="button"
              onClick={finish}
              disabled={!state.id}
              data-tile-feed-finish
              aria-label={say(TILES.finish)}
              className={`${pill} grid place-items-center border-[var(--accent)] bg-[var(--accent)] text-white disabled:opacity-60`}
            >
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
                <rect x="3" y="3" width="10" height="10" rx="1.5" />
              </svg>
            </button>
          </>
        ) : (
          <>
          {(["LEFT", "RIGHT"] as const).map((side) => (
            <button
              key={side}
              type="button"
              onClick={() => press(side)}
              aria-label={say(side === "LEFT" ? BABY.left : BABY.right)}
              data-tile-feed-side={side}
              className={`${pill} ${plain}`}
            >
              {say(side === "LEFT" ? TILES.leftShort : TILES.rightShort)}
            </button>
          ))}
          </>
        )}
      </div>
    </Frame>
  );
}

/**
 * A list's tile: how much is left, and a "+" that adds to it from a drawer without going
 * to the list — the row of three then ends in a button on every kind, so they line up.
 */
function ListTile({ view, say }: { view: Extract<TileView, { kind: "list" }>; say: Say }) {
  const [open, setOpen] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const { state, pending, handleSubmit } = useFormAction(addListItem, {
    onSuccess: (form) => {
      setAdded(input.current?.value.trim() || null);
      form.reset();
      input.current?.focus();
      router.refresh();
    },
  });
  const error = state && !state.ok ? state.error : null;
  const done = view.total > 0 && view.open === 0;
  return (
    <>
      <Frame glyph={view.face ?? "📝"} label={view.title}>
        <Link href={`/lists/${view.id}`} className="press-text block" data-tile-list={view.id}>
          <Value>{done ? "✓" : view.open}</Value>
          <Detail>{say(done ? TILES.listDone : TILES.listLeft)}</Detail>
        </Link>
        <div className="mt-1 flex gap-1">
          <button
            type="button"
            onClick={() => {
              setAdded(null);
              setOpen(true);
            }}
            data-tile-list-add
            aria-label={say(TILES.listAddTo, { list: view.title })}
            className={`${TILE_PILL} ${TILE_PLAIN}`}
          >
            <span aria-hidden="true">+ {say(TILES.listAdd)}</span>
          </button>
        </div>
      </Frame>
      <Modal open={open} onClose={() => setOpen(false)} size="drawer" title={say(TILES.listAddTo, { list: view.title })}>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-col">
          <input type="hidden" name="listId" value={view.id} />
          <ModalBody>
            <input
              ref={input}
              name="text"
              autoFocus
              autoComplete="off"
              enterKeyHint="done"
              aria-label={say(TILES.listAddPlaceholder)}
              placeholder={say(TILES.listAddPlaceholder)}
              className="h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
            />
            {added && !error && (
              <p className="mt-2 text-sm text-slate-600" role="status">
                {say(TILES.listAdded, { name: added })}
              </p>
            )}
          </ModalBody>
          <ModalFooter>
            {error && (
              <p className="mb-2 text-sm text-red-700" role="alert">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="press-button h-11 flex-1 rounded-full border border-slate-200 bg-white text-sm font-semibold text-slate-700"
              >
                {say(APP.close)}
              </button>
              <button
                type="submit"
                disabled={pending}
                className="press-button h-11 flex-[2] rounded-full bg-[var(--accent)] text-sm font-semibold text-white disabled:opacity-60"
              >
                {say(TILES.listAddSave)}
              </button>
            </div>
          </ModalFooter>
        </form>
      </Modal>
    </>
  );
}

/**
 * The knitting counter counted on last, one press away: the same count the count page
 * keeps (`setKnitCount`, told the number to land on), so a press here and one there
 * cannot disagree. The number links to the count page itself.
 */
function KnitTile({ view, say }: { view: Extract<TileView, { kind: "knit" }>; say: Say }) {
  const router = useRouter();
  const counter = view.counter;
  const [count, setCount] = useOptimistic(counter?.count ?? 0);
  if (!view.project) {
    return (
      <LinkTile href="/knitting">
        <Frame glyph="🧶" label={say(TILES.knitLabel)}>
          <Value>–</Value>
          <Detail>{say(TILES.knitNothing)}</Detail>
        </Frame>
      </LinkTile>
    );
  }
  const href = counter ? `/knitting/${view.project.id}/count?c=${counter.id}` : `/knitting/${view.project.id}`;
  return (
    <Frame glyph="🧶" label={view.project.name}>
      <Link href={href} className="press-text block" data-tile-knit={view.project.id}>
        <Value>{counter ? count : "–"}</Value>
        <Detail>
          {counter
            ? counter.target
              ? `${say(TILES.knitOf, { target: String(counter.target) })} · ${counter.name}`
              : counter.name
            : say(TILES.knitNoCounter)}
        </Detail>
      </Link>
      <div className="mt-1 flex gap-1">
        {counter ? (
          <button
            type="button"
            data-tile-knit-count
            aria-label={say(TILES.knitOneMore, { name: counter.name })}
            onClick={() => {
              const next = count + 1;
              const at = Date.now();
              startTransition(async () => {
                setCount(next);
                if (await setKnitCount(counter.id, next, at).catch(() => false)) router.refresh();
              });
            }}
            className={`${TILE_PILL} ${TILE_PLAIN}`}
          >
            <span aria-hidden="true">+1</span>
          </button>
        ) : (
          <Link href={href} className={`${TILE_PILL} ${TILE_PLAIN}`}>
            {say(TILES.knitOpen)}
          </Link>
        )}
      </div>
    </Frame>
  );
}

/** A tile that only leads somewhere: the word to press, and a few saying what it does. */
function GoTile({ href, prefetch, glyph, label, go, hint }: { href: string; prefetch?: boolean; glyph: string; label: string; go: string; hint: string }) {
  return (
    <LinkTile href={href} prefetch={prefetch}>
      <Frame glyph={glyph} label={label}>
        <p className="truncate text-base leading-tight font-semibold text-[var(--accent-text)]">{go}</p>
        <Detail>{hint}</Detail>
      </Frame>
    </LinkTile>
  );
}

function Tile({ view, say, language }: { view: TileView; say: Say; language: HomeLanguage }) {
  switch (view.kind) {
    case "recipe":
      return (
        <GoTile href={`/recipes?${CREATE_PARAM}`} glyph="🍲" label={say(TILES.newRecipe)} go={say(TILES.create)} hint={say(TILES.newRecipeHint)} />
      );
    case "random":
      // Never fetched ahead: every request draws a recipe, and it is the press that should.
      return (
        <GoTile href={RANDOM_RECIPE_PATH} prefetch={false} glyph="🎲" label={say(TILES.randomLabel)} go={say(TILES.randomGo)} hint={say(TILES.randomHint)} />
      );
    case "cook":
      return <GoTile href={`/pantry?${COOK_PARAM}`} glyph="🥘" label={say(TILES.cookLabel)} go={say(TILES.cookGo)} hint={say(TILES.cookHint)} />;
    case "task":
      return <GoTile href={`/tasks?${CREATE_PARAM}`} glyph="🧹" label={say(TILES.taskLabel)} go={say(TILES.create)} hint={say(TILES.taskHint)} />;
    case "plan":
      return (
        <LinkTile href="/meals">
          <Frame glyph="🗓️" label={say(TILES.planLabel)}>
            <Value>{say(TILES.planOf, { planned: view.planned, days: view.days })}</Value>
            <Detail>{say(TILES.planHint)}</Detail>
          </Frame>
        </LinkTile>
      );
    case "list":
      return <ListTile view={view} say={say} />;
    case "knit":
      return <KnitTile view={view} say={say} />;
    case "sleep":
      return <SleepTile view={view} say={say} language={language} />;
    case "feed":
      return <FeedTile view={view} say={say} language={language} />;
  }
}

const KIND_NAMES: Record<TileKind, Phrase> = {
  sleep: TILES.kindSleep,
  feed: TILES.kindFeed,
  recipe: TILES.kindRecipe,
  random: TILES.kindRandom,
  cook: TILES.kindCook,
  plan: TILES.kindPlan,
  task: TILES.kindTask,
  knit: TILES.kindKnit,
};
const KIND_GLYPHS: Record<TileKind, string> = { sleep: "💤", feed: "🍼", recipe: "🍲", random: "🎲", cook: "🥘", plan: "🗓️", task: "🧹", knit: "🧶" };

/**
 * A place nobody has filled, and the only place the dashboard explains how to fill one —
 * so the explanation is where the thumb has to go, and gone the moment it is not needed.
 */
function EmptyTile({ say, onOpen }: { say: Say; onOpen: () => void }) {
  // A tap opens the chooser too: an empty place has nothing else a press could mean.
  return (
    <button
      type="button"
      onClick={onOpen}
      data-tile-empty
      className="press-card relative flex h-full min-h-[104px] w-full flex-col justify-center rounded-2xl border border-dashed border-slate-300 px-3 py-2 text-left text-slate-500"
    >
      <span className="block text-xs font-semibold text-slate-600">{say(TILES.emptyTitle)}</span>
      <span className="block text-[11px] leading-snug">{say(TILES.emptyHint)}</span>
    </button>
  );
}

/** What a choice is called, for the chooser and `/profile`. */
function choiceName(choice: TileChoice, lists: readonly TileList[], say: Say): { glyph: string; name: string } {
  const listId = tileListId(choice);
  if (listId) {
    const list = lists.find((l) => l.id === listId);
    return { glyph: list?.face ?? "📝", name: list?.title ?? "…" };
  }
  const kind = choice as TileKind;
  return { glyph: KIND_GLYPHS[kind], name: say(KIND_NAMES[kind]) };
}

/**
 * The tiles as chosen, with the press just made shown at once — the dashboard behind the
 * drawer changes under the thumb, not a round trip later.
 */
export function useTiles(stored: TileSlot[]) {
  const [tiles, show] = useOptimistic(stored);
  const change = (next: TileSlot[]) =>
    startTransition(async () => {
      show(next);
      const form = new FormData();
      for (const tile of next) form.append(TILE_FIELD, tile ?? "");
      await setDashboardTiles(form);
    });
  return [tiles, change] as const;
}

/** The drawer that chooses what one place holds: the shortcuts, the numbers, the lists. */
export function TileChooser({
  slot,
  tiles,
  lists,
  onChange,
  onClose,
}: {
  slot: number | null;
  tiles: TileSlot[];
  lists: readonly TileList[];
  onChange: (tiles: TileSlot[]) => void;
  onClose: () => void;
}) {
  const say = sayIn(useLanguage());
  const modules = useModules();
  const shortcuts = TILE_KINDS.filter((kind) => tileIsOn(kind, modules));
  const current = slot === null ? null : tiles[slot];
  const option = (choice: TileChoice) => {
    const { glyph, name } = choiceName(choice, lists, say);
    const chosen = choice === current;
    const elsewhere = !chosen && tiles.includes(choice);
    return (
      <li key={choice}>
        <button
          type="button"
          aria-pressed={chosen}
          onClick={() => {
            if (slot !== null) onChange(setTile(tiles, slot, choice));
            onClose();
          }}
          className={`press-button flex min-h-12 w-full items-center gap-3 rounded-xl border px-3 py-2 text-left ${
            chosen ? "border-[var(--accent)] bg-[var(--accent)] text-white" : "border-slate-200 bg-white text-slate-800"
          }`}
        >
          <span aria-hidden="true" className="text-lg">{glyph}</span>
          <span className="min-w-0 flex-1 truncate font-semibold">{name}</span>
          {elsewhere && (
            <span className="shrink-0 text-xs text-slate-500">{say(TILES.inPlace, { n: tiles.indexOf(choice) + 1 })}</span>
          )}
        </button>
      </li>
    );
  };
  const heading = (text: string) => (
    <h3 className="mt-4 mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase first:mt-0">{text}</h3>
  );
  return (
    <Modal open={slot !== null} onClose={onClose} size="drawer" title={say(TILES.chooseTitle, { n: (slot ?? 0) + 1 })}>
      <ModalBody>
        {shortcuts.length > 0 && heading(say(TILES.shortcuts))}
        <ul className="flex flex-col gap-2">{shortcuts.map(option)}</ul>
        {modules.includes("lists") && heading(say(TILES.lists))}
        {!modules.includes("lists") ? null : lists.length === 0 ? (
          <p className="text-sm text-slate-500">{say(TILES.noLists)}</p>
        ) : (
          <ul className="flex flex-col gap-2">{lists.map((list) => option(listTile(list.id)))}</ul>
        )}
        {current && (
          <button
            type="button"
            onClick={() => {
              if (slot !== null) onChange(setTile(tiles, slot, null));
              onClose();
            }}
            className="press-button mt-4 flex min-h-12 w-full items-center justify-center rounded-xl border border-dashed border-slate-300 px-3 text-sm font-semibold text-slate-600"
          >
            {say(TILES.clear)}
          </button>
        )}
      </ModalBody>
    </Modal>
  );
}

function HeldTile({ onHold, tone, children }: { onHold: () => void; tone?: string; children: ReactNode }) {
  const hold = useLongPress(onHold);
  return (
    <div {...hold} data-tone={tone} className="h-full min-w-0 select-none [-webkit-touch-callout:none]">
      {children}
    </div>
  );
}

/**
 * The row of three under the greeting, each of the person's own choosing. Holding one
 * opens the chooser for that place; `/profile` has the same choice spelled out.
 */
export function DashboardTiles({
  tiles: stored,
  views,
  lists,
  drawnAt,
}: {
  tiles: TileSlot[];
  /** One per choice in `tiles`, keyed by the choice. */
  views: Record<string, TileView>;
  lists: TileList[];
  /** When the server drew this (ms), so a copy out of the router's cache is asked again. */
  drawnAt: number;
}) {
  const language = useLanguage();
  const say = sayIn(language);
  const [tiles, change] = useTiles(stored);
  const [slot, setSlot] = useState<number | null>(null);
  // A timer on a tile follows the other parent's phone, as `/baby` does.
  useFollow(Object.values(views).some((view) => (view.kind === "sleep" || view.kind === "feed") && view.baby), drawnAt);
  return (
    <>
      <div className="grid grid-cols-3 gap-2" data-tiles={tiles.map((tile) => tile ?? "-").join(" ")}>
        {tiles.map((choice, index) => {
          const view = choice ? views[choice] : undefined;
          return (
            <HeldTile
              key={choice ?? `empty-${index}`}
              tone={choice ? (tileListId(choice) ? "list" : choice) : undefined}
              onHold={() => setSlot(index)}
            >
              {!choice ? (
                <EmptyTile say={say} onOpen={() => setSlot(index)} />
              ) : view ? (
                <Tile view={view} say={say} language={language} />
              ) : (
                // Chosen a moment ago; the page brings its numbers on the refresh.
                <Frame glyph={choiceName(choice, lists, say).glyph} label={choiceName(choice, lists, say).name} />
              )}
            </HeldTile>
          );
        })}
      </div>
      <TileChooser slot={slot} tiles={tiles} lists={lists} onChange={change} onClose={() => setSlot(null)} />
    </>
  );
}

/** The same choice on `/profile`: the three places spelled out, each with its own "Change". */
export function DashboardTilesSetting({ tiles: stored, lists }: { tiles: TileSlot[]; lists: TileList[] }) {
  const say = sayIn(useLanguage());
  const [tiles, change] = useTiles(stored);
  const [slot, setSlot] = useState<number | null>(null);
  return (
    <>
      <ul className="flex flex-col divide-y divide-slate-100">
        {tiles.map((choice, index) => {
          const { glyph, name } = choice ? choiceName(choice, lists, say) : { glyph: "", name: say(TILES.emptyRow) };
          return (
            <li key={choice ?? `empty-${index}`} className="flex min-h-14 items-center gap-3 py-1.5" data-tile-slot={index + 1}>
              <span
                aria-hidden="true"
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg ${
                  choice ? "accent-tint-bg" : "border border-dashed border-slate-300"
                }`}
              >
                {glyph}
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block truncate font-semibold ${choice ? "text-slate-800" : "text-slate-400"}`}>{name}</span>
                <span className="block text-xs text-slate-500">{say(TILES.inPlace, { n: index + 1 })}</span>
              </span>
              <button
                type="button"
                onClick={() => setSlot(index)}
                aria-label={say(TILES.changeNamed, { n: index + 1 })}
                className="press-button flex h-9 shrink-0 items-center rounded-full border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-600"
              >
                {choice ? say(TILES.change) : say(TILES.add)}
              </button>
            </li>
          );
        })}
      </ul>
      <TileChooser slot={slot} tiles={tiles} lists={lists} onChange={change} onClose={() => setSlot(null)} />
    </>
  );
}
