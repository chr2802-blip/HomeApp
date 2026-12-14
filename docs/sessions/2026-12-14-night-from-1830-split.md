# Night from 18:30, and a nap that runs into the night is split

- **Date** — 2026-12-14
- **Branch** — `claude/kind-johnson-576b9n`
- **PR** — not yet
- **Reached production** — not yet

## The idea

Night sleep should start at 18:30 rather than 19:00, and a sleep from 18:15 to 23:00
should count 15 minutes as nap and the rest as night — one sleep, two parts.

## The route

Grep for `isNightSleep` → one rule in `src/lib/baby.ts`, four readers (chart rows, the
strip, the timeline's title, the bedtime trend). Added `nightBeginsAt`/`splitAtNight`,
pointed the readers at them, unit tests, a demo row (yesterday's bedtime at 18:15) and a
screenshot of the Danish day chart.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | small | Decided: only the evening splits, not the morning |
| Reading the codebase | small | `isNightSleep` had every reader in one grep |
| Building | medium | |
| Tests | small | |
| Review, CI, deploy | — | |

## What should have been quicker

The cold container: `npm run setup` ran while the code was written, so it cost little, but
it was the longest single wait.

## What CLAUDE.md did not say

Nothing missing; the baby section's nap/night bullet now describes the split.
