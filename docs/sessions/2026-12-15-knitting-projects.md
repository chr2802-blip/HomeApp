# Knitting, phase 1: projects, yarn, needles and a row counter

- **Date** — 2026-12-15
- **Branch** — `claude/keen-lamport-fxpheg`
- **PR** — none yet
- **Reached production** — not yet

## The idea

The knitting tab had stand-in data. Phase 1 of an agreed plan (projects → PDF patterns →
AI-read steps → stash, "what can I knit", notes per step, dashboard tile, abbreviations):
real projects with yarn (colour, dye lot, skeins, price → total), start and end days, and a
full-screen row counter. Mid-session the owner added: price only on the project's own page,
a time and a log on the counter, and needles per project with a warning when the same
needle is planned on two projects in overlapping days.

## The route

1. Proposal in chat, three questions back (whose, where PDFs come from, the order).
2. Schema (`KnitProject`, `KnitYarn`, `KnitCounter`, all `ownerId` through `ownDb`), pages,
   counter screen, screenshot.
3. Browser test found the project page showing the old count after closing the counter
   (router cache). `setKnitCount` now revalidates, and the counter reads its props once.
4. Feedback round: `KnitCountLog` (a press's moment, by the phone's clock), the overview
   lost its prices, and `KnitNeedle` replaced the free-text needles column. Days may now
   lie ahead, so `projectStatus` takes `today`.
5. The unpushed migration was rewritten twice as the schema moved.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | short | a proposal first, then three questions |
| Reading the codebase | short | the wardrobe was the template for everything owned by a person |
| Building | long | two rounds of new asks mid-build |
| Tests | medium | a real router-cache bug; stale test templates |
| Review, CI, deploy | — | |

## What should have been quicker

- **Rewriting a migration that was already applied left the test templates stale.**
  `homehub_test` and `homehub_e2e` remember migrations by name, so a migration edited
  under the same name is never applied to them again: the integration suite failed with
  bare `PrismaClientKnownRequestError`s on the new table. Dropping the template
  databases fixed it. Written into CLAUDE.md under *Deployment*.

## What CLAUDE.md did not say

- The stale-template trap above, now in CLAUDE.md.

## Decided rather than known

- **Needles are structured** (size in hundredths of a mm, kind, optional length) rather
  than the pattern's wording, because the clash check has to compare them. A length left
  out matches any length. A project with no start day clashes with nothing.
- **Days ahead are a plan**: a start in the future is "planned", an end in the future
  keeps a project on the needles. There is no status column.
- **A counter press is logged at the phone's moment**, held to the last 30 days and
  never ahead of the server, so a press sent late is logged when it happened. A press
  that changes nothing writes no log row. Presses are sent one at a time from a queue,
  so a quick run of taps is logged tap by tap.
- Prices are øre, because yarn is priced 54,95 kr.
- The counter's clash check assumes one of each needle. There is no needle inventory yet
  (the owner deferred it).
