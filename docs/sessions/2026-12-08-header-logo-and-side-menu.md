# The header's logo goes home, and its actions move to a side menu

- **Date** — 2026-12-08
- **Branch** — `ccr-b3b54de6-tl6gxx`
- **PR** — not yet
- **Reached production** — not yet

## The idea

Pressing the home's picture and name in the header should go to the dashboard; what it
used to open (pantry, settings, profile, homes) plus Log out moves to a menu at the right,
opening as a side panel.

## The route

Read `home-menu.tsx`, the layout and `Modal` → wrote `HomeLink` + a side-panel `HomeMenu`
with its own keyframes → screenshot sent → fixed the five specs that pressed the header's
Log out directly → ran the 13 specs touching the header (98 passed). Waiting on the user's
answer about the ☰ icon, which the tab bar's Menu also uses.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | small | |
| Reading the codebase | small | `openHomeMenu` already existed in fixtures, which kept test churn to one line per spec |
| Building | moderate | |
| Tests | moderate | build + 13 specs, ~3 min |
| Review, CI, deploy | — | not yet |

## What should have been quicker

`npm run screenshot -- --press "<name> — home menu"` needed the demo home's display name
("The Flat"), and guessing it ("Flat", then a pantry name grepped from the seed) cost two
runs. CLAUDE.md lists the demo homes by slug (`flat`, `da`, `empty`) but not by the names
the header shows.

## What CLAUDE.md did not say

The demo homes' display names — noted here rather than in CLAUDE.md since the slug is
what `--home` takes; the header section of CLAUDE.md is updated for the new menu.

## Decided rather than known

- ☰ as the menu's icon (same as the tab bar's Menu) — asked the user.
- Panel width `min(20rem, 85vw)`, from the right at every width, Log out as a bordered
  button at the foot.
