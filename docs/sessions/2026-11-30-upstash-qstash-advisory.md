# Upgrade Upstash SDKs after Upstash's security advisory

- **Date** — 2026-11-30
- **Branch** — `claude/upstash-sdk-security-mh65po`
- **PR** — not yet
- **Reached production** — not yet

## The idea

Upstash's advisory (2026-11): upgrade every Upstash package. Of the two repos, only
HomeApp uses one, `@upstash/qstash` (2.11.3 → 2.13.0, "untrusted ids, names and publish
destinations"). It applies here: `cancelTimerPush` sends a message id that came from the
browser straight into `messages.get`/`messages.cancel`, i.e. into a request path.

## The route

Grep both repos → bump the package → read the SDK's new `toPathSegment` → add our own
guard (`MESSAGE_ID`) and a test that a path-shaped id never reaches QStash → push.

## Where the time went

| Stage | Roughly | Notes |
| --- | --- | --- |
| Understanding the ask | short | which repo, which package |
| Reading the codebase | short | `cook-timer-push.ts`, the DELETE route |
| Building | short | |
| Tests | short | one integration test |
| Review, CI, deploy | most of it | lockfile change is `ALWAYS_HIGH`: the whole browser suite |

## What should have been quicker

Nothing was repeated; the cost is the full browser suite that a lockfile-only bump forces.

## What CLAUDE.md did not say

Nothing missing for this.

## Decided rather than known

- `MESSAGE_ID` (`/^[A-Za-z0-9_-]+$/`) is stricter than the SDK's own check. QStash ids
  seen are `msg_` plus letters and digits; if Upstash ever issues an id with another
  character, stopping a timer would quietly not cancel its push (the timer would still ring).
