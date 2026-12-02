# A wardrobe and a knitting corner, as tabs of HomeHub

- **Date** — 2026-12-02
- **Branch** — `claude/lucid-allen-7ywp3m`
- **PR** — none yet
- **Reached production** — not yet

## The idea

Started as a separate app (outfits planned on a calendar, a capsule-wardrobe rotation,
knitting projects, yarn and patterns) and became two new pinnable tabs inside HomeHub
part way through. The wardrobe is **a person's own**, not the household's — "only me,
I share myself" — which is the first thing in this codebase owned by a person rather
than a home.

## The route

1. A separate repo (Skuffen) was scaffolded and then abandoned when the owner chose to
   fold it into HomeHub. Everything there is obsolete.
2. Two tabs (`wardrobe`, `knitting`) with section pills and stand-in data, pushed at
   `RISK=high` because the tab bar is shared by every page.
3. Real clothes: `WardrobeItem` with `ownerId`, `ownDb(userId)` beside `homeDb`, a fixed
   list of kinds, season and work/leisure, price and purchase day, a picture. A grid three
   to a row, chips to filter by kind, edit and delete behind the three dots.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | long | separate app → tab in HomeHub; who owns a wardrobe |
| Reading the codebase | medium | photos, home-db, actions, chips |
| Building | medium | |
| Tests | medium | the first push's e2e failed one unrelated spec (contention) |
| Review, CI, deploy | long | a full browser suite run is ~11 min, run in the background |

## What should have been quicker

- **The decision to build inside HomeHub came after a separate repo was set up.** Asking
  "a new app, or a tab of the one you have?" first would have saved a whole scaffold.
- **The first push's output was lost to a `| tail`** — exactly what CLAUDE.md warns of.

## What CLAUDE.md did not say

- **A baby milestone's picture was being swept an hour after it was chosen.**
  `sweepUnclaimedPhotos` listed every relation that can hold a picture except
  `milestones`. Fixed, and `tests/unit/photo-sweep.test.ts` now walks `Photo`'s relations
  in the schema and fails on any the sweep does not ask about — so `wardrobeItems` (and
  the next one) cannot be forgotten the same way.
- **There was no way to own something as a person.** `ownDb(userId)` (`src/lib/own-db.ts`)
  is `homeDb`'s twin over `ownerId`; `tests/unit/own-db.test.ts` holds its list to the
  schema. Written into CLAUDE.md under *Home-scoped data goes through homeDb*.

## Decided rather than known

- A person's piece of clothing keeps its picture as a `Photo` filed under whichever home
  was on screen when it was chosen, like an avatar. Deleting that home takes the picture
  (`SetNull`) and leaves the piece.
- The kinds are a fixed list: tops, knitwear, trousers & skirts, dresses, coats, shoes,
  bags, accessories. Season is all year / summer / winter; worn for is both / work / free
  time. Price is whole kroner.
