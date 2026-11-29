# Dashboard tiles looked half-finished; the feed clock ran on through a pause

- **Date** — 2026-11-29
- **Branch** — `ccr-bf2e677a-g4mo0f`
- **PR** — none yet
- **Reached production** — not yet

## The idea

From a phone screenshot: the three tiles under the greeting looked unfinished (each kind
laid out differently, the list tile saying "3 … 3 tilbage"), and the breastfeed tile's
clock kept counting after pause.

## The route

Read `dashboard-tiles.tsx` → found the clock ran from `startedAt` on purpose ("pauses
included") → passed the banked seconds and `runningSince` from the dashboard instead →
one shared `Frame` for every tile → screenshots running/paused → e2e spec updated with a
check that the paused clock stands still → verify.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | small | |
| Reading the codebase | small | one component, one page |
| Building | medium | |
| Tests | medium | e2e build for one spec |
| Review, CI, deploy | — | |

## What should have been quicker

Screenshotting a *state* (feed paused) needed two runs of `npm run screenshot`, each a full
page load, because the steps act on one page and the shot is taken at the end — fine, but
compositing two shots side by side failed (`setContent` cannot load `file://` images).

## What CLAUDE.md did not say

That the feed tile's clock deliberately counted pauses. Now written in the baby-log
section: the tile's clock is time fed.
