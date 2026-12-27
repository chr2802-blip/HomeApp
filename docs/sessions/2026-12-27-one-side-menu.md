# One side menu, and the profile in the header

- **Date** — 2026-12-27
- **Branch** — `claude/relaxed-cray-nepqh2`
- **PR** — not yet
- **Reached production** — not yet

## The idea

A phone had two ☰: the header's side menu and the tab bar's drawer of tabs. Merge them
behind the tab bar's Menu, with the choice of tabs at the top, and put the way to the
profile where the header's ☰ was.

## The route

Read both menus → split `HomeMenu` into a button and `HomePanel`, which `BottomNav` opens
with `NavPins` on top → screenshot → dropped the Home row from `NavPins`, so the entries
below show without scrolling → specs, docs.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | small | an annotated screenshot said it all |
| Reading the codebase | small | |
| Building | small | |
| Tests | most of it | the browser suite, because every page's frame changed |
| Review, CI, deploy | — | not yet |

## What should have been quicker

The 2026-12-08 session asked whether two ☰ on one screen was right and left it open. The
answer was this session: a duplicate icon was a duplicate menu.

The first push failed on `modules.spec.ts`, unrelated to this change: Playwright's click on a
row of a page still sliding in scrolls it (121px here), the tab bar can go out with that
scroll, and the next press on the bar waits 30s for it. The spec now scrolls back to the
top before pressing the bar; another spec that presses it after a row wants the same.

## What CLAUDE.md did not say

That a phone has one side menu. It says so now, under *Administration is two different
things* and *The tab bar*.

## Decided rather than known

- A desktop keeps ☰ in the header beside the profile, because it has no tab bar to open
  the menu from.
- Profile stays an entry in the side menu as well as in the header.
- The tabs' list no longer has a Home row: Home is always in the bar.
