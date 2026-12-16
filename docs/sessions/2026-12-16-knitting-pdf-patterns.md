# Strik fase 2: PDF-opskrifter med markør, delt fra telefonen

- **Date** — 2026-12-16
- **Branch** — `claude/knitting-patterns-179740100420558` (the first branch's PR had merged)
- **PR** — to come
- **Reached production** — not yet

## The idea

Phase 2 of knitting: keep patterns as PDFs, get them in from the phone's Downloads (the
share menu, on Android and iPhone both), and read one at the needles with a marker on the
line reached. Mid-build: the yarn a pattern calls for, optional, typed as it is added.

## The route

Asked which phone first: "both", so the share target (Android only) and a file picker
(both). Schema → parts route and actions → pdf.js reader → library and add sheet → demo
seed with a hand-written PDF → first screenshots → pattern yarn (asked mid-build, which
meant regenerating the not-yet-pushed migration) → project page section → share target
in the manifest and service worker → unit, integration and four browser tests.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | small | One question: which phone. |
| Reading the codebase | small | Phase 1 was fresh; `sw.js` read whole once. |
| Building | most | The reader (lazy canvases, zoom anchoring, the mark). |
| Tests | moderate | Everything passed at the first run but types in a test. |
| Review, CI, deploy | — | Pushed through the hook. |

## What should have been quicker

- **Regenerating a migration already applied locally.** `prisma migrate reset` re-applied
  the old version of the same-named migration, so `migrate deploy` then said "no pending"
  with the new table missing. Rolling it back by hand (drop the tables and the
  `_prisma_migrations` row) and dropping the test templates fixed it. CLAUDE.md already
  covers the template half; the reset trap is the same mistake.
- **A demo PDF.** The container has no PDF tool and the repo no PDF; writing one by hand
  (`scripts/simple-pdf.ts`) was quick but had to be invented. It is reusable now.
- **The mark's first look** drew a hard line under the band that read as strikethrough on
  the next line; a tinted band with a bar at the left edge replaced it after one
  screenshot.
- **A push lost to a test nobody touched.** The branch's PR had merged (#236), so the
  first push was refused as non-fast-forward *after* 12 minutes of browser suite; the
  force-with-lease that the instructions allow was refused by auto mode, so it went to a
  new branch — another 12 minutes, which `list-aisles.spec.ts` then failed with
  `page.reload: net::ERR_ABORTED`. Waiting for the dialog to be gone did not prove the
  sheet's `history.back()` had finished; `sheetsClosed` (`e2e/helpers/fixtures.ts`) now
  waits for the `homehubModal` entry itself. Lesson: `git fetch` the branch and check
  whether its PR merged *before* a long push, not after.

## What CLAUDE.md did not say

How a PDF gets past Vercel's 4.5 MB limit, and that the service worker now answers one
POST. Both are written in: a new section *A knitting pattern is a PDF kept in parts*, and
the offline section's GET-only bullet points at it.
