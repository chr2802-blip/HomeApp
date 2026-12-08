# Forside: lister væk, farvede tiles, bud på madplanen

- **Date** — 2026-12-08
- **Branch** — `ccr-129d6530-qhef04`
- **PR** — not yet
- **Reached production** — not yet

## The idea

From a phone screenshot: remove "Most used lists" from the dashboard, give the three tiles
soft colours of their own instead of the card's cream, and offer other UIs for "Coming up"
(the dashboard's meal plan strip). The third is a design question, so it went back as
three screenshots before anything was finished.

## The route

Setup (Postgres down, Prisma client stale) → read the dashboard and the tiles → removed the
lists section → `data-tone` per tile and one CSS block → three meal-plan variants behind a
temporary `?mp=` switch → screenshots → asked which. Waiting on the answer; the `?mp=`
switch comes out once one is chosen. The household chose A (the strip) with the recipe's
picture in a circle, and a press opening the recipe; the other two variants and `?mp=`
were removed. (B was built first from a misread answer, then swapped for A.)

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | short | "madplanen" read as the dashboard strip, since the message was about the front page |
| Reading the codebase | short | the dashboard page is one file |
| Building | most | three variants |
| Tests | short | unit suite; e2e specs that looked for "Most used lists" updated |
| Review, CI, deploy | — | not yet |

## What should have been quicker

The demo's Alex has `["sleep", "feed", ""]` as tiles, so a list tile (and its colour) is
not on screen without editing the database by hand. Screenshots clipped with `--clip` are
still covered by the fixed tab bar unless `--height` is made larger than the page. The
demo's recipes have no pictures, so showing "the recipe's picture in the circle" took a
throwaway script drawing gradients on a canvas and storing them as `Photo` rows — a demo
recipe or two with a picture in `demo-household.ts` would have saved it.

## What CLAUDE.md did not say

That `--clip` on a section near the bottom comes out with the tab bar drawn over it — the
fix is `--height 1800`. Not added to CLAUDE.md yet; worth one line if it bites again.

## Decided rather than known

The tile colours: sleep and feed borrow the baby page's soft colours, a list is sky
(`#e3eef7`) and a recipe peach (`#f9e6dc`) — chosen by eye, none green/red/amber.
