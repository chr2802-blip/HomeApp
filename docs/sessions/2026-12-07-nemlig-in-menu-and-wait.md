# Nemlig in the list's three dots, and a wait that moves

- **Date** — 2026-12-07
- **Branch** — `ccr-143834c0-0abgtt`
- **PR** — not opened
- **Reached production** — not yet

## The idea

Move the "Nemlig" button beside a list's title into its three-dot menu; then (asked
mid-session) make the wait while the basket fills look alive — a still basket and one line
read as an error.

## The route

`NemligSend` became a controlled sheet (`open`/`onClose`, reviews on opening) and
`ListMenu` gained `nemlig` and a "Send to Nemlig" entry with a new `basket` icon. The wait
became `NemligWait`: items dropping into the basket, stage lines (or, while filling, the
name of each item), a paced bar, an "x of n" count, and a "still working" line past twice
the typical time. Screenshots needed a delaying proxy in front of the Nemlig stub.
`e2e/nemlig.spec.ts` now opens the menu.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | short | |
| Reading the codebase | short | `ListMenu` already had the extra-entry pattern |
| Building | medium | |
| Tests | medium | unit + the one e2e spec |
| Review, CI, deploy | — | |

## What should have been quicker

Screenshotting the wait: the stub answers instantly, and a blanket delay made the search
outlast the screenshot script's 8s step timeout. A proxy delaying only `/basket/` worked.
Also: `--press` takes the label in the home's language ("Handlinger for …" in `da`).

## What CLAUDE.md did not say

How to catch a Nemlig wait on screen — now in the Nemlig section.

## Decided rather than known

The pacing (7s for the search, ~0.9s per line for the filling) is a guess, not measured
against real Nemlig. The drop animation loops, like the AI wait, because it is only on
screen while a request is out.
