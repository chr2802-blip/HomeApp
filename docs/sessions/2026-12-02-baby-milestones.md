# Baby milestones: a third tab on /baby with a timeline of firsts

- **Date** — 2026-12-02
- **Branch** — `ccr-8b23f015-92rdob`
- **PR** — #219, merged; follow-up fix for the sheet scrolling sideways on an iPhone
- **Reached production** — not yet

## The idea

"Lærte at kravle, 11 november" as a timeline, a third tab right of the charts, after an
example screenshot. Agreed scope: the basics (day, title, note, picture), the age at each
milestone (needs `Baby.bornOn`), suggested firsts as chips, a face per milestone, and
"a year ago today" on the dashboard.

## The route

Ideas first and a question back, then: schema + migration → lib (`baby-milestones.ts`) →
copy → actions → fields, timeline, panel → demo seed → screenshots sent → dashboard line →
unit tests. Waiting on the household for three choices (where "a year ago today" lives,
chip layout, the card's look) before the browser tests and the PR.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | small | One round of ideas, one answer |
| Reading the codebase | medium | The pager, the log's portalled "+", ItemMenu, photos |
| Building | most | |
| Tests | small | Two language-test rules met only on the first run |
| Review, CI, deploy | — | Push from a cloud container, in the background |

## What should have been quicker

- **The migration.** `mkdir` of the new migration folder *before* `prisma migrate diff
  --from-migrations` makes the diff fail (P3015, an empty folder), and the RLS line I then
  wrote alone into `migration.sql` was applied by `migrate deploy`, failed (no table yet),
  and left the dev database marked failed (P3009) until `prisma migrate resolve
  --rolled-back`. Written into CLAUDE.md under Deployment.
- **The language test** refuses a `Plural` whose `one` drops `{count}`, and a date pattern of
  two tokens that is the same in both languages (`"MMMM yyyy"`). Both are in the test's
  rules, but only found by running it.

## What CLAUDE.md did not say

How to write a migration by hand in this repo without the trap above — added.

## Decided rather than known

- A milestone is its own table (`BabyMilestone`), not a `BabyEvent` kind: a day with a
  story, not an instant with a length.
- Suggestions carry no "typical age", so the timeline is not an exam.
- The face set is its own (`MILESTONE_EMOJI_CHOICES`), not `EMOJI_CHOICES`, whose rows are
  household chores.
- "A year ago today" takes the greeting's line only on a quiet day and then beats the
  streak — pending the household's choice of a row in "Today" instead.
- On a phone the line runs down the left; it alternates sides only from `md`.

## Follow-up: the sheet scrolled sideways on an iPhone

A `<fieldset>` is `min-width: min-content` by default, so the row of icons inside it widened the
whole sheet to ~1500px. `min-w-0` on the fieldset fixes it; the e2e spec now asks every element in
the sheet whether it scrolls sideways (rows meant to scroll carry `data-sideways`). Worth knowing
for any fieldset holding a sideways-scrolling row.
