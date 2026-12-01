# Baby charts: switching week/month took too long

- **Date** — 2026-12-01
- **Branch** — `ccr-f16d5243-1n4icp`
- **PR** — not yet
- **Reached production** — not yet

## The idea

"Too long from pressing month or week until something happens — optimise it, or give us a
loader." Both, it turned out: the server's own work was most of the wait.

## The route

Benchmarked the chart functions on a realistic month (920 entries): `summarise` 1.3s and
`dayTotalsTrend` 1.4s. Both went through `chartDay`, which called `clipToDay` for every
entry on every day, and each call converted the day's bounds through the time zone again.
The fix works out the bounds once per day, rules out entries off the day with two
comparisons, and hands the bounds to `clipToDay`. A month now takes about 65 ms.
Then a press lights the pill at once and dims the charts while the server draws
(`ChartsPending`), and the log's and the charts' queries run side by side instead of
one after the other (`LogPanel`).

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | short | |
| Reading the codebase | short | |
| Building | most | the benchmark found the cause in one run |
| Tests | short | existing chart tests cover the behaviour |
| Review, CI, deploy | — | |

## What should have been quicker

The `dayTotalsTrend` added in #213 doubled an already slow path without anybody timing
it. The demo household's fortnight of log is too small to feel it. A month of realistic
data in `db:demo` would have shown it on the first screenshot.

## What CLAUDE.md did not say

That `dayBounds` is a time-zone conversion and expensive in a loop. Now in the baby
charts bullet.
