# Pause and stop on the dashboard's sleep tile

- **Date** — 2026-12-01
- **Branch** — `ccr-6c7229f9-62zfln`
- **PR** — none yet
- **Reached production** — not yet

## The idea

A running sleep on the dashboard should offer a pause and a stop icon, like the breast
feed tile. It meant giving a sleep a paused state, which it never had.

## The route

Read the feed tile and the sleep actions → chose `details.pausedAt` on a running sleep
over "pause = end it" (a stopped sleep and a paused one would be the same row) → lib,
action, tile, unit test, e2e spec → screenshots of both states.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | small | |
| Reading the codebase | small | CLAUDE.md's baby section pointed at the right files |
| Building | medium | |
| Tests | small | one spec, ~25s after the e2e build |
| Review, CI, deploy | — | |

## What should have been quicker

Postgres was down at session start again; `npm run setup` fixed it in one go.

## What CLAUDE.md did not say

How a paused sleep is stored — now written into the baby section.

## Decided rather than known

- Ending a paused sleep ends it at the pause rather than at the press.
- The /baby page shows a paused sleep as asleep with its clock stopped; it has no pause
  control of its own yet.
