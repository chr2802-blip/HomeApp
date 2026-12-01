# Baby log slow to catch up — dashboard to /baby, and phone to phone

- **Date** — 2026-12-01
- **Branch** — `ccr-063fd217-lonsn3`
- **PR** — not yet
- **Reached production** — not yet

## The idea

A sleep stopped on the dashboard tile took too long to show on `/baby`, and the same
between two phones. Both came from `useFollow`: a plain 30 s `router.refresh()`, with no
Realtime nudge like the lists have, and nothing that noticed a page served out of the
router's cache (the tab bar's `prefetch` keeps a full copy of `/baby`).

## The route

Read `useFollow`, `useListFollow`, `list-signal.ts` and `realtime.ts` → generalised the
channel join (`followHomeSignal`) and the broadcast (`broadcast`) → `BABY_CHANGED` nudge
from every baby action's `refresh(homeId)` → `useFollow` hears it, polls 10 s / 30 s live,
and refreshes a page whose `drawnAt` is over 5 s old on arrival. Unit, integration
(baby, realtime) and the three baby/dashboard-tile browser specs green.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | small | CLAUDE.md already said "no Realtime nudge for it yet" |
| Reading the codebase | small | the list follow is a good template |
| Building | small | |
| Tests | most | Postgres was down in the container; `npm run setup` started it |
| Review, CI, deploy | — | |

## What should have been quicker

Nothing in the code; the cold container (Postgres stopped) was the wait, as in earlier notes.

## What CLAUDE.md did not say

That the tab bar's `prefetch` serves `/baby` from the router cache, so a page that follows
the household also has to check its own age on arrival. Now under *The baby log*.

## Decided rather than known

- The real cause on one phone is inferred (prefetched copy / navigation during the
  action), not reproduced; the `drawnAt` check covers both.
- 10 s fallback poll without Realtime, 5 s staleness threshold — chosen, not measured.
- No two-phone browser test: the suites run without Supabase, so it would test only the
  10 s poll. Realtime is confirmed only on two real phones.
