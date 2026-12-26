# Share recipes with other homes

- **Date** — 2026-12-26
- **Branch** — `claude/quirky-mendel-3vxggk`
- **PR** — not yet
- **Reached production** — not yet

## The idea

Share recipes from the recipe list, one or many, with any other home. The recipe lives in its
own home, edits show everywhere, ratings are common, and the other home can remove it.

## The route

A share row rather than a copy, one reader (`recipeReach`) swapped in wherever a home reads
its recipes, then the sheet and the bar's fifth button. One round of screenshots.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | small | "all homes" read as every home on the installation |
| Reading the codebase | most | every place that reads a recipe or its headings |
| Building | medium | |
| Tests | medium | the full browser suite, since the schema changed |
| Review, CI, deploy | — | |

## What should have been quicker

Finding every reader of a recipe. `homeDb(…).recipe` was written out in ten places, each
meaning either "has" or "owns" with nothing saying which.

## What CLAUDE.md did not say

That difference. It is now its own section, "A recipe lives in one home and can be shown in
others".

## Decided rather than known

- Any member may share, with every home on the installation, so every home's name is visible.
- A shared recipe cannot be edited or shared on by the home it is shared with.
- Removing one takes that home's planned days with it, as deleting a recipe does.
- The recipe keeps the language of the home it lives in; it is not translated.
