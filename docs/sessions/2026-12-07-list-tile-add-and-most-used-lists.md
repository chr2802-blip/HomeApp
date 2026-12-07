# Dashboard tiles line up, a list tile adds, most used lists replace favourites

- **Date** — 2026-12-07
- **Branch** — `ccr-90fbe0d6-cbvjls`
- **PR** — not yet
- **Reached production** — not yet

## The idea

From a phone screenshot: the three tiles had too much white space (the list tile had no
button row, so its number floated), the sleep tile should say when the sleep began, and
the list tile should offer a shortcut to add something in a drawer. Mid-session: remove
favourite lists entirely, and show the most used lists on the dashboard instead of the
recent ones.

## The route

Tiles first (`ListTile` in `dashboard-tiles.tsx`, "siden kl. HH:mm" under the sleep
clock), screenshot, then the favourites removal: schema + migration dropping
`ListFavorite` and adding `ListItem.updatedAt`, `byUse`/`recentListUse` in
`list-counts.ts`, star removed from the lists page and list page, tests rewritten.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | small | |
| Reading the codebase | small | tiles were one file |
| Building | most | favourites touched 18 files |
| Tests | some | integration + e2e rewrite |
| Review, CI, deploy | push runs the full suite (prisma changed) | |

## What should have been quicker

The demo household's third tile is empty, so screenshotting a list tile needed
`--hold "Tomt felt" --tap "Indkøb"` — which persisted the choice into the demo database
anyway. Giving Alex a list in tile three in `demo-household.ts` would save the step.

## What CLAUDE.md did not say

Nothing missing; the "most used" ranking and the list tile's drawer are now written into
the dashboard section of CLAUDE.md and `docs/design/week-and-dashboard.md`.

## Decided rather than known

- "Most used" = rows touched in the last 30 days (`ListItem.updatedAt`), then size, then
  newest — the household's ranking, not per person.
- Existing rows get today's timestamp in the migration, so the first month leans on size.
- The add drawer is a `drawer` sheet even though it holds a field: asked for by name, and
  it is one field.
