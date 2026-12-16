# Knitting, phase 4: stash, what to knit, step notes, the dashboard tile, abbreviations

- **Date** — 2026-12-16
- **Branch** — `claude/knitting-phase-4`
- **PR** — not opened (asked for only on request)
- **Reached production** — not yet

## The idea

The five things left from the knitting plan, plus two asked for along the way: the AI
fills the needle list from the pattern (changeable for a different gauge), and a yarn
band is scanned with the camera so colour and dye lot are typed for you.

## The route

Schema and migration (three tables) → stash page and "what can I knit" → the band reader
(sixth model reader) → needles and gauge in the reading → step notes → dashboard tile →
abbreviations (reading, glossary, page) → tests, which found two real bugs (below) → docs.
A screenshot went out after each visible piece.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | small | the plan was set in phase 1 |
| Reading the codebase | moderate | tiles, `ownDb`, the copy catalogue's typing |
| Building | most | seven features in one branch |
| Tests | moderate | unit, integration, e2e; the integration suite found the bugs |
| Review, CI, deploy | — | push only |

## What should have been quicker

- **`ownDb` silently supported only half of Prisma's writes.** `createMany` and `upsert`
  typechecked and then threw at runtime ("does not know how to scope"), so the needles
  from a reading and every step note failed in the dev server with nothing in `tsc`. Only
  the integration suite showed it. `ownDb` now scopes both, and CLAUDE.md says which
  operations it knows.
- **A `"use server"` file exporting a constant** (`MAX_STEP_NOTE`) blanked every page that
  imported it, and the screenshot came back white. The dev log named it at once; the
  screenshot alone did not.
- **A copy namespace needs `as const`, not `satisfies Record<string, Phrase>`**: with
  `satisfies` the slots of a phrase are not inferred and `say(x, { slot })` fails to
  typecheck with "Expected 1 arguments".

## What CLAUDE.md did not say

`ownDb`'s supported operations — now written under the knitting section. The other two
are general Next/TypeScript facts this note records.

## Decided rather than known

- Built-in abbreviations: two glossaries (Danish/English patterns), chosen by counting
  common words; a tie is Danish. The lists are hand-written and short.
- The pattern's own abbreviation list is explained last and untranslated, so a built-in
  translated meaning wins where both know one.
- The dashboard tile shows the counter with the newest `updatedAt` in an unfinished
  project — "the one you were just knitting".
- Needles from a reading are written only onto a project with none.

## Afterwards: remnants in grams

Asked once phase 4 was pushed: a remnant is rarely a whole skein. `KnitStashYarn.restGrams`
(nullable, migration `20261219120000_knit_stash_rest_grams`) sits beside `skeins`;
`groupHolds` turns it into a share of a skein through `gramsPerSkein`. Quicker would have
been: nothing in particular. A Python string replace matched the same `-skeins` label in
`KnitYarnFields` first, which is the usual risk with a repeated JSX snippet; assert a
count of one before replacing.
