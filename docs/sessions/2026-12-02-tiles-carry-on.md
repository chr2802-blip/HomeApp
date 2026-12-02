# Carry on a sleep or a feed from the dashboard's tiles

- **Date** — 2026-12-02
- **Branch** — `claude/sharp-mayer-308s8z`
- **PR** — not opened
- **Reached production** — not yet

## The idea

"It should be possible to carry on sleep and breastfeeding from the front page's tiles, as
under baby." `/baby` already offers "carry on" for 30 minutes after a stop
(`resumableSleep` / `resumableFeed`, `resumeSleep` / `resumeFeed`); the tiles did not.

## The route

Read `dashboard-tiles.tsx`, the dashboard page's tile views and the two resume actions →
the page passes each tile its `resumable` → the sleep tile, inside the window, shows ▶
(carry on) beside "New"; the feed tile puts ▶ before V/H, and carrying on leaves the feed
paused with its time, exactly as `/baby` does → screenshot with SQL that moved the newest
sleep and feed to "ended a few minutes ago" → extended the two tile specs.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | small | the actions already existed |
| Reading the codebase | small | |
| Building | small | |
| Tests | most | cold container setup, then an e2e build |
| Review, CI, deploy | | |

## What should have been quicker

The demo household never has a sleep or feed that ended in the last 30 minutes, so seeing
the new state meant hand-written SQL against the dev database. A `db:demo` flag (or a
row in `demo-household.ts`) for "just woke / just fed" would make it one command.

Running `baby.spec.ts` alongside the tile specs dropped one unrelated test under
contention; it passed alone in 3s, as CLAUDE.md predicts.

## What CLAUDE.md did not say

Nothing missing for this one; the baby section now says the carry-on is offered on the
tiles too.

## Decided rather than known

- Carrying a feed on from the tile leaves it **paused** (as `/baby`'s sheet does), so it
  is two presses — ▶ then a side — rather than one guessing the side.
- The sleep tile's second button is labelled "Ny"/"New" (aria: "A new sleep").
- A tile drops the offer by its own clock once 30 minutes have passed; the server still
  refuses a late press.
