# Modules per home, more tiles, and a word when a recipe is shared

- **Date** — 2026-12-26
- **Branch** — `claude/quirky-mendel-3vxggk`
- **PR** — none yet
- **Reached production** — not yet

## The idea

Switch lists, food and so on off per home; more front-page shortcuts (a random recipe); a
push to a home a recipe is shared with. Added along the way: a share mark on the recipe
card, no category chips in a home without categories, and a look at the AI call times.

## The route

Read every place a tab is drawn → schema and `modules.ts` → screenshots to the household
→ tests → docs. A module turned out to be exactly a tab, so no second list was needed.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | short | |
| Reading the codebase | most of it | what a tab touches is spread over ~20 files |
| Building | moderate | one gate per route root, the rest one-line conditions |
| Tests | moderate | |
| Review, CI, deploy | not yet | |

## What should have been quicker

Finding every place that links from one module to another ("Add to list" in the food, the
pantry's "What can we cook"): there was no list of them. CLAUDE.md now has one.

## What CLAUDE.md did not say

`expectedSeconds` for a save (15s) and for a knitting pattern (45s) were guesses waiting
for measurements nobody went back for: production measured 6.1s and 9.9s. Both are set
now, and a reader without a name on Admin → System fails a unit test.

Storage silently left out every table added after the first few (knitting patterns, clothes):
nothing tied the query to the schema. `tests/unit/storage.test.ts` now walks it.

## Decided rather than known

- Members of a home with a module off get no "ask your admin" button, only the way home.
- With one list and the pantry off, `/lists?new` still shows the overview: that is where "New list" lives.
- Pink is `#d63384`: a paler one could not carry white words on its buttons.
- Clothes and knitting belong to a person, so Storage charges them to the first home that person joined.
- A home whose food is switched off is not told about recipes shared with it.
- The knitting wait is paced from three calls only.
