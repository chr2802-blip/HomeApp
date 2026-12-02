# Big milestones: some firsts drawn larger than the rest

- **Date** — 2026-12-02
- **Branch** — `ccr-8b23f015-92rdob`
- **PR** — #221 (expected)
- **Reached production** — not yet

## The idea

"Highlight some milestones as bigger than others — how could they look?" The household asked
for five looks in screenshots and picked the first: a card across the whole timeline with the
picture on top. Plus a "Kun de store" filter.

## The route

Five looks as a throwaway `?hl=1..5` branch inside `MilestoneCard`, guessing "big" from the
title, screenshotted and sent → choice → reverted, then the real thing: a `big` column, the
tick box (hidden "off" first, like `SeasonalField`), `setMilestoneBig` in the three dots, the
card, the filter, the demo seed (a striped stand-in picture on "Første skridt"), a unit test
and one e2e test.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | small | one question with previews; answer was "show me five" |
| Reading the codebase | small | knew the files from the session before |
| Building | medium | mockups first, then the real version |
| Tests | medium | two red runs from attribute values (below) |
| Review, CI, deploy | — | push in the background |

## What should have been quicker

The e2e test failed twice on `toHaveAttribute(name, "")` for React boolean `data-*`
attributes, which React writes as `"true"`. Each failure cost a rerun of the spec.

## What CLAUDE.md did not say

That `data-ready` reads `"true"`, and that `ItemMenu`'s `label` is a bare name (the milestone
cards had been passing "Actions for …" and so read "Actions for Actions for …" since #219).
Both now written into CLAUDE.md beside the three-dots note under Commands.

## Decided rather than known

- The filter starts off on every visit and is drawn only once a big milestone exists.
- A big card resets the left/right alternation on a desktop's two-sided timeline.
- A big milestone without a picture shows its face large on the home's tint.
