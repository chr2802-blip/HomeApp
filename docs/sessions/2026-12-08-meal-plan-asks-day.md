# "Tilføj til madplan" asks which day

- **Date** — 2026-12-08
- **Branch** — `ccr-41d43c0e-2jiczo`
- **PR** — not opened
- **Reached production** — not yet

## The idea

"Add to meal plan" in a recipe's three dots booked the next open day without asking. It
now opens a drawer of the next 14 days, each saying what it already holds; a press plans
the recipe there through `planMeal` (replacing what was there) and says so in a snack.

## The route

Found the menu item, saw it could not own a sheet (CLAUDE.md said so), drew the sheet
beside the menu: in `RecipeDirectory`'s shared `sheet` state, and through a new
`RecipeMenu` wrapper on the recipe page (`ListMenu`'s shape). `addRecipeToNextOpenDay`
replaced by `upcomingMealDays`, read when the sheet opens. One round on the wording: "I
stedet for Kyllingekarry" read wrong on the recipe's own day, so the line just names
what is planned.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | 1 min | |
| Reading the codebase | 5 min | |
| Building | 10 min | |
| Tests | 5 min | |
| Screenshots | 5 min | two misses on the screenshot steps |

## What should have been quicker

Two screenshot runs failed on step names: "Actions for X" is Danish in `--home da`, and
`--tap "Fredag"` found nothing because the row's text is split across spans and `--tap`
matches exactly. Both now in CLAUDE.md's screenshot paragraph.

## What CLAUDE.md did not say

The two above — written in.
