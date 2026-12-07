# The recipe page's rating, multiplier and "Add to list" on the card

- **Date** — 2026-12-07
- **Branch** — `ccr-143834c0-0abgtt`
- **PR** — not opened yet
- **Reached production** — not yet

## The idea

The household wanted the recipe page's heart, 1× and cart buttons on the recipe list's
cards too. They went into the card's three dots: "Rating", and "Add to list" with the
multiplier at the top of its sheet.

## The route

`AddToListMenu` took an `open` prop for a sheet with no trigger, and `RecipeRatingSheet`
and `RecipeAddToListSheet` wrap the existing parts. `RecipeDirectory` draws one of each,
opened from the menu. The page now also selects `servings` and this person's newest
rating. Screenshots came first, then two e2e tests. The first version of the e2e test
expected "400 g pasta" on the list and failed.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | short | the screenshot's marks did not come through; read as all three |
| Reading the codebase | medium | SheetButton / AddToListMenu / TimesProvider |
| Building | medium | |
| Tests | medium | one wrong assumption about what the multiplier writes |
| Review, CI, deploy | — | |

## What should have been quicker

I assumed the multiplier scales the list's text. It doesn't: the list gets
`shoppingText`, and only the pantry count follows the multiplier. That cost one
failed e2e run.

## What CLAUDE.md did not say

That a test of the multiplier must ask the pantry. It is now under the recipe list's
choosing section.

## Decided rather than known

- I read "the marked actions" as the rating, the multiplier and "Add to list"; the marks
  were not visible in the image.
- The actions sit in the three dots rather than as buttons on the card, because the card
  is one link and has no room for them.
- The multiplier starts at 1× on every opening.
