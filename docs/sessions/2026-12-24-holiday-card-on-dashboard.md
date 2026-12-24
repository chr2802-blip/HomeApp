# The holiday card on an otherwise empty front page

- **Date** — 2026-12-24
- **Branch** — `claude/optimistic-johnson-8bq145`
- **PR** — not yet
- **Reached production** — not yet

## The idea

On holiday with no dinner planned, the front page said only "Nothing needs doing today".
Asked for: show the holiday card there instead.

## The route

One pass: the dashboard draws the existing `HolidayCard`, the e2e spec covers it, screenshot.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | small | a screenshot said it |
| Reading the codebase | small | dashboard, `HolidayCard` |
| Building | small | |
| Tests | most | building for the browser suite |
| Review, CI, deploy | — | |

## What should have been quicker

The card's own comment already said it was drawn on the dashboard "while away", and the
page drew it only once back. Holding the comment to the page in the first session would
have saved this one. The new e2e test was also written twice: a night out is a meal plan row
that draws no dinner on the dashboard, so it does not hide the card.

## What CLAUDE.md did not say

When the dashboard draws the away card. Now in the holiday section.

## Decided rather than known

"Nothing to show" is no dinner today; dinners planned for later days do not hide the card.
