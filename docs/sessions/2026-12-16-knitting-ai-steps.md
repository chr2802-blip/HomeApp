# Strik fase 3: en opskrift læst op i trin, med størrelse og tællere med mål

- **Date** — 2026-12-16
- **Branch** — `claude/knitting-ai-steps`
- **PR** — not yet
- **Reached production** — not yet

## The idea

AI reads a knitting PDF into steps, the knitter chooses a size, and a step that says
"repeat 11 times" becomes a counter that counts to the right number for that size.

## The route

Schema (pattern `reading`, project `size`/`step`, counter `step`) → `knit-reading.ts`
(slots per size) → the reader (`knit-read.ts`, PDF sent as a document) → a route with
room for it → steps on the project page → demo reading and the first screenshot →
the step on the counting screen → unit, integration and browser tests, all passing first
time once written.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | short | the plan from phase 1 held |
| Reading the codebase | medium | how readers are bounded and tested (`ai-readers.test.ts`), the counter screen |
| Building | most | the size-slot shape of a step was the decision everything else hangs from |
| Tests | medium | the stub needed a fourth branch (`isPattern`) |
| Review, CI, deploy | — | |

## What should have been quicker

Finding out how long a route may run on this project. Every page says `maxDuration = 60`,
nothing says why or what the plan allows, and a pattern's answer is longer than 60s can
hold. It took asking Vercel (team, project) and still not getting the plan back; 300 rests
on the project being created after fluid compute became the default.

## What CLAUDE.md did not say

How long a function may run here, and whether 60 is a choice or a ceiling. Not answered:
the project's plan was not readable from the Vercel tools. Worth one line once somebody
knows.

## Decided rather than known

- `maxDuration = 300` on the read route, which needs fluid compute (Hobby's ceiling with it).
- Sonnet 5.5 at `low` effort, like the recipe readers; the PDF itself rather than text
  taken out of it, so a size table reads as a table. A pattern over 22 MB is refused.
- Steps stay in the pattern's own language and abbreviations; nothing is translated.
- With no size chosen, a number is written "6 (7) 7 (8) 9", every other one in brackets.
- One counter per step, reused if counted again; its target follows the chosen size.

## Afterwards, on the same branch

- **Several other costs** (the household's ask): `KnitProject.otherCost` became `KnitCost`
  rows, each with a name and an amount; the migration copies an existing amount into a row
  named "Andet"/"Other" by the owner's language. Owned model: `OWNED_MODELS`, `NO_HOME_ID`,
  the lint regex and RLS all needed it — the four places a new owned model has to be named.
- **The date field overflowing on iPhone** (screenshot from the household): iOS Safari
  gives `input[type=date]` its own intrinsic width and ignores `w-full`; `globals.css`
  now drops its native appearance. Not checked on a real iPhone — no WebKit here.
- What should have been quicker: nothing new; the owned-model checklist is already in CLAUDE.md.
