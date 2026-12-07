# Every three-dot menu as a drawer; no "Choose several"

- **Date** — 2026-12-07
- **Branch** — `ccr-143834c0-0abgtt`
- **PR** — not opened yet
- **Reached production** — not yet

## The idea

Two requests: drop "Vælg flere" from the recipe card's menu (press and hold is enough),
and open every context menu in a drawer instead of a small panel.

## The route

`ContextMenu` became a `Modal size="drawer"` headed by the thing's name. All the
positioning code went. A closing `Modal` got `aria-hidden` so it is never a second
`dialog`. I made it `inert` first: two e2e tests failed, because a tap during the exit
reached the "+" underneath and reopened the same sheet before it had unmounted, with its
old error still showing. The old panel animation test was rewritten for the drawer, at a
phone's width.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | short | |
| Reading the codebase | medium | Modal's history hand-over had to be checked |
| Building | short | |
| Tests | long | one full browser run, then the inert regression |
| Review, CI, deploy | — | |

## What should have been quicker

The `inert` regression only showed in the full browser run. Neither the unit tests nor
the screenshots could catch it.

## What CLAUDE.md did not say

That a closing sheet's backdrop is what stops a tap from reopening it mid-exit. It is now
written beside the three-dots rule.

## Decided rather than known

- The header's home menu is a dropdown, not a context menu, and was left alone.
- `MENU_EXIT_MS` and the `menu-in`/`menu-out` keyframes are no longer used by the menu.
  They were left in place because the token is still read elsewhere.
