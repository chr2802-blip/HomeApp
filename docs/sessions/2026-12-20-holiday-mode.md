# Holiday mode for the household's tasks

- **Date** — 2026-12-20
- **Branch** — `claude/relaxed-clarke-cscaw1`
- **PR** — not yet
- **Reached production** — not yet

## The idea

Reminders kept arriving on holiday. Asked for: a holiday mode under Tasks that stops the
notifications and hides tasks on the front page. Decided with the user: the whole home,
and on coming home offer to spread the jobs that fell due.

## The route

One proposal round in chat (per home vs per person, what happens on return), then built in
one pass: `Home.homeAgainOn`, `src/lib/holiday.ts`, actions, `HolidayCard` on `/tasks` and
the dashboard, the reminder job's filter. Screenshot sent before tests. Then unit,
integration and one e2e spec.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | small | one question back to the user |
| Reading the codebase | small | tasks page, analysis, dashboard, reminder job |
| Building | most | |
| Tests | some | |
| Review, CI, deploy | — | `npm run verify` includes the whole browser suite and outlasts a 10-minute tool call |

## What should have been quicker

`npm run verify` was run in the foreground under a 10-minute timeout and was cut off in the
browser suite after the other suites had passed. It should have been run in the background
from the start, as the push already is.

## What CLAUDE.md did not say

That the analysis never moves an overdue job — so the homecoming could not reuse
`analyseBalance` and needed its own spread. Now said in the new holiday section.
