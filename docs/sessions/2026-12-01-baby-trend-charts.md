# Baby charts: awake/nap/night and breastfeed trends, bedtime flipped

- **Date** — 2026-12-01
- **Branch** — `ccr-f16d5243-1n4icp`
- **PR** — not yet
- **Reached production** — not yet

## The idea

Two more "over time" charts on `/baby?tab=charts`: the running median of hours awake,
napping and asleep at night in one graph, and the same for breastfeeds per day. And turn
the bedtime/waking chart so a later time is higher, not lower.

## The route

Read `baby-charts.ts` and the component, added `dayTotalsTrend` beside `sleepTimesTrend`
(same 7-day window, same rows fetched), generalised `TrendPanel` to several series and a
scale that runs upwards, screenshot, then unit tests. One test round: my own hand
arithmetic forgot that a night is split across two days; the code was right.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | short | |
| Reading the codebase | short | the charts are two files |
| Building | most | |
| Tests | short | one wrong expectation |
| Review, CI, deploy | — | |

## What should have been quicker

Writing test expectations by hand for `chartDay`: a night clips across two days, so a
day's night hours are its morning plus its evening. Easy to forget; now in the test's comments.

## What CLAUDE.md did not say

That the trends share one SVG panel and count only finished days — added to the baby
log's charts bullet.
