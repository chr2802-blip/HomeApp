# The dashboard's ring counts today, and /tasks can analyse how the jobs fall

- **Date** — 2026-12-07
- **Branch** — `ccr-79c58103-3r391l`
- **PR** — not yet
- **Reached production** — not yet

## The idea

The ring beside the greeting should hold only today's tasks, and finishing them all should
be celebrated more. And because the household's jobs bunch up on some days, `/tasks`
should get an "Analyse" button that looks at the setup and suggests how to spread it out.

## The route

`weekWorkload` → `dayWorkload` (same "being owed wins" rule, bound at tomorrow's
midnight); `WeekRing` → `DayRing`, filled solid with 🎉 when the day is done, plus
`DayCelebration` (the lists' confetti, a buzz and a snack, once per day per phone via
`localStorage`). The analysis was decided as arithmetic rather than a model call:
`analyseBalance` lays out the next 28 days of every recurring task and greedily picks moves
that lower the sum of squares of jobs per day, plus one hand-over between members. Two
one-task actions (`shiftTaskDue`, `reassignTask`) make a suggestion real. Screenshots sent
before tests. Second round, after the household looked: more celebration (a `big`
confetti, a medal mid-screen, rings of light), moves of up to 7 days, and a best day for
*every* job (worked out by turns until nothing moves) with "Move all".

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | short | "cirkel diagrammet" = the week ring |
| Reading the codebase | short | CLAUDE.md pointed straight at `lib/week.ts` and `Celebration` |
| Building | most | the balancing rule (what may move, how far, what counts as better) |
| Tests | some | unit for the analysis, integration for the actions and the day, one e2e |
| Review, CI, deploy | — | |

## What should have been quicker

The demo household had no bunched days, so the analysis had nothing to show until three
weekly jobs on today's weekday were added to `demo-household.ts` — now there for the next
session.

The medal was first drawn inside the ring's own box: a `fixed` overlay rendered inside
the dashboard's animated header is held by the transformed ancestor. Portalling to
`<body>` fixed it; CLAUDE.md now says so beside `DayCelebration`.

## What CLAUDE.md did not say

Nothing missing; the week ring's paragraph is rewritten for the day ring, and the analysis
has a paragraph under *A task is one of two things*.
