# Fix what the January audit found

- **Date** — 2027-01-01
- **Branch** — `claude/laughing-wozniak-7q4h8t`
- **PR** — not yet
- **Reached production** — not yet

## The idea

The monthly audit ("Audit 2027-01") named two things that should be fixed and a dozen that
could be. Asked to fix them: both, and the bounded ones of the rest.

## The route

Measured first: 100 kB of nested `<div>` held the import's parser for six seconds. Counting
tags before parsing was dropped for counting in the parser itself (`loadHtml`), because
which end tag closes what depends on the tables around it.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | small | the report was the list |
| Reading the codebase | medium | every caller of the rate limiter |
| Building | medium | |
| Tests | most | the browser suite, twice with the audit's own run |
| Review, CI, deploy | — | |

## What should have been quicker

Postgres stopped by itself between the audit's run and this one, and the first test run
failed on it. Same as five notes in December.

`checkRateLimit` and `recordFailedAttempt` were two calls everywhere, so the 2026-12 fix for
passwords left ten other callers with the same race. One `takeAttempt` would have been one fix.

## What CLAUDE.md did not say

That a page's HTML goes through `loadHtml`; that a person's patterns have a ceiling. It also
still described a block of lists on the dashboard, gone since #233. All written in.

## Decided rather than known

- 300 MB of patterns a person. How much room the database has was not looked at.
- Past three in a quarter of an hour a share is still made, only not told.
- Not done: the major upgrades, splitting `baby-log.tsx`, and the weight of the list pages.
