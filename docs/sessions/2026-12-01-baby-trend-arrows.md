# Baby trends: awake/nap/night split in three, a trend arrow on every number

- **Date** — 2026-12-01
- **Branch** — `ccr-f16d5243-1n4icp` (restarted from `main` after #213)
- **PR** — not yet
- **Reached production** — not yet

## The idea

A follow-up to #213: split the combined awake/nap/night trend into three panels, each with
its median as a number, and give every trend's number an arrow for up, down or level.

## The route

Added `trendDirection` (latest median against the one `TREND_NIGHTS` back, flat under a
threshold per kind), `TrendArrow` beside `TrendPanel`'s number, and three panels with their
own scales. Screenshot, then the unit tests. No loops.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | short | "up or down" needed a rule: a window back, with a dead band |
| Reading the codebase | none | same files as #213 |
| Building | most | |
| Tests | short | |
| Review, CI, deploy | — | |

## What should have been quicker

The resumed container's Postgres was down again. `npm run setup` fixed it in one go,
as CLAUDE.md says.

## What CLAUDE.md did not say

Nothing new. The baby charts bullet now names `trendDirection`.
