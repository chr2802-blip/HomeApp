# Baby tiles say how long since the last sleep and feed

- **Date** — 2026-11-30
- **Branch** — `claude/charming-noether-st1ftx`
- **PR** — not yet
- **Reached production** — not yet

## The idea

The dashboard's Søvn and Amning tiles showed only "Start" / V·H when idle. Asked: say how
long since the last one, and for feeds which side (V/H) was last.

## The route

Read `dashboard-tiles.tsx` and the dashboard's baby query; `src/lib/baby.ts` already had
`sleepState`, `lastFeed` and `lastBreastSide` for `/baby`'s top tiles, so the change was
widening the query to the last three days and handing two more fields to each tile view.
One screenshot of each state, unit tests and lint.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | short | the screenshot settled which tiles |
| Reading the codebase | short | the helpers existed |
| Building | short | |
| Tests | waiting | `npm run setup` on a cold container |
| Review, CI, deploy | | |

## What should have been quicker

The cold container: `npm run setup` ran for several minutes before anything could be
checked — this session was on the Default environment rather than HomeApp.

## What CLAUDE.md did not say

Nothing missing; the baby section now records what the idle tiles show.
