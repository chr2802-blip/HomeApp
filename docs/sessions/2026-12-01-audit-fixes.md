# Fixing a security and performance audit

- **Date** — 2026-12-01
- **Branch** — `claude/laughing-wozniak-q40swj`
- **PR** — none opened (asked not to)
- **Reached production** — not yet

## The idea

Twelve audit findings at once: a critical Next advisory, the AI monthly limit's two
blind spots, password guesses racing the rate limit, push endpoints on any host,
Realtime failing silently, photo bytes read before the access check, four slow queries,
two IP ranges, tenancy hygiene, a bundle size and docs.

## The route

One commit per finding, each with its tests, run file by file and then `npm test` whole.
Loops: the reminder job's new query went into the wrong slot of its `Promise.all`
(caught by its tests at once); `ratingSummaries` first went into `rating.ts`, which client
components import, and had to move to its own module; a Nemlig burst test assumed the
burst would use up the allowance, which record-first counting makes conservative.
Item 11 (dnd-kit dynamic on `/lists/[id]`) was looked at and skipped: `nav-pins.tsx`
loads dnd-kit through `bottom-nav.tsx` in the app layout, so it is in every page's shared
chunk already, and the list page would save nothing unless the tab bar's drawer went
lazy too — a shared-component change out of proportion to an "if cheap".

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | small | the audit's file:line refs were close |
| Reading the codebase | medium | rate-limit callers, the four readers, realtime/health |
| Building | large | twelve items |
| Tests | medium | integration DB was quick once a role existed |
| Review, CI, deploy | large | the pre-push hook's full browser suite (package.json forces high) |

## What should have been quicker

Standing up Postgres. The cluster here was shared with another project whose agent had
already set the `postgres` password, and `npm run setup` would have reset it (it only
skips that when `.env` exists). The fix was a dedicated role and a hand-written `.env`;
that is now in CLAUDE.md beside the Postgres line.

Seeing the System page needed a super admin, and the demo household has none: the role
was set on demo Alex by hand in the dev database for the screenshot and put back.

## What CLAUDE.md did not say

- How to run setup on a cluster another project owns — added under Commands.
- `homeDb`'s model list was seven of eighteen — now examples, the rest from the schema.
- Password checks, the AI failure charge, push hosts, Realtime's broken state and the
  actions lint block are each written where their section lives.

## Decided rather than known

- An unpriced model is charged at the table's dearest input and output rates.
- A failed AI call is charged as (sent characters / 3) input tokens plus the whole
  `max_tokens` output, only for a schema rejection or a timeout, with no duration.
- The account-wide password cap is 30 an hour; `join` shares `login`'s count; a refused
  try takes its rows back out so a locked door is not kept locked by hammering.
- Push hosts: `fcm.googleapis.com`, `*.push.apple.com` (with `web.push.apple.com`),
  `updates.push.services.mozilla.com`, `*.notify.windows.com`, port 443 only.
- Realtime with some but not all four settings, or a URL that is not http(s), is
  "broken": off as before, but logged once, shown on Admin → System and degrading
  `/api/health`. The latest failed broadcast is one `ServiceFailure` row (new table).
- `/tasks` draws the latest 100 finished one-offs; the fold counts those.
- The test push is limited at the default eight a quarter-hour and says so past it.
