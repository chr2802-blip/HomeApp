# Baby growth: weight, length and head against normal curves

- **Date** — 2026-12-03
- **Branch** — `ccr-076219a1-vqnkq1`
- **PR** — not yet (first draft shown to the household, questions open)
- **Reached production** — not yet

## The idea

A fourth tab under Baby, "Vækst": weight, length and head circumference written down,
drawn on three charts with the normal-growth percentile curves and the baby's place on
them. Inspiration was a screenshot of another app using CDC curves.

## The route

Read how the milestones tab was added (#219 touched exactly the files a new baby tab
needs — `git show --stat` of it was the map) → found the reference data → schema,
migration, lib, actions, view → demo rows → screenshot → questions back to the household
(WHO or Danish curves, which percentile lines, a full-screen chart). The answer: WHO is
fine; the list of measurements becomes a button opening a sheet, and every chart — on
Grafer too — opens across the screen when pressed. Built as `ChartZoom`, turned sideways
on an upright phone.

A Playwright locator with an unquoted attribute value holding dashes
(`[data-growth-row=2026-06-01]`) is not a valid CSS selector — quote it.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | small | |
| Reading the codebase | small | the milestones commit was the template |
| Finding the WHO data | medium | who.int and cdc.gov are blocked by the proxy; npm is not |
| Building | most | |
| Tests | not yet | |

## What should have been quicker

Getting the reference tables. The WHO's and the CDC's hosts are refused by the
container's network, which cost two probes; the tables were then taken out of an
MIT-licensed npm package (`@pedi-growth/core`) fetched with `npm pack` into the
scratchpad, never installed. The phrase-typing trap — `say(GROWTH[key])` with a dynamic
key fails because the union contains phrases with slots — cost one compile round.

## What CLAUDE.md did not say

That a new tab on `/baby` is: a `?tab=` value and event file beside
`milestone-events.ts`, a panel in `page.tsx`'s `SwipePager`, a row in `SECTIONS`, a label
in `APP.sections`, and a branch in `AddSheets`' "+". Written into CLAUDE.md under the
new growth section.

## Decided rather than known

- WHO Child Growth Standards (0–5 y) rather than the Danish curves or the CDC's; the
  household has been asked.
- The WHO's own five lines (3, 15, 50, 85, 97), the 15–85 band shaded.
- Kept every seventh day of the WHO's daily tables and interpolated.
- Sex is asked on the tab rather than guessed, and stored on `Baby` (nullable).
