# HomeHub

Lists, tasks and recipes for a household. Multi-tenant: everything belongs to a
**home**, and people belong to as many homes as they have been invited into. Next.js App
Router, Prisma, Postgres, on Vercel.

Read this before changing anything. Every rule below exists because the alternative was
tried and caused a bug.

**This file is the rules. [`docs/design/`](docs/design/) is why they are the rules** — the
reasoning, the thing that was tried first, and what broke. Follow a link when a rule looks
arbitrary or when you are about to change the thing it governs; you do not need to read
them to work here. Nothing was deleted in the move: what a rule below summarises is set
out in full over there.

## Commands

```bash
npm run setup        # make a cold checkout able to run the suites — the first thing to run
npm run dev          # local dev server
npm run verify       # lint + types + schema check + all tests — what the pre-push hook runs
npm test             # vitest (unit + integration)
npm run e2e          # Playwright (builds the app first)
npm run e2e:build && npx playwright test e2e/x.spec.ts   # one spec: the server serves .next, so build first
npm run db:studio    # browse the database
```

**`npm run setup` first, in any checkout you did not set up yourself.** It probes and then
fixes, in order: `node_modules`, the generated Prisma client, Postgres, and Playwright's
browser — and it ends by launching a browser and closing it again, so "ready" means the
suites can actually start rather than that four files are in place. It is safe to run
twice, it never touches an existing `.env`, and `node scripts/dev-setup.mjs check` is the
same probes with nothing fixed, which is what the SessionStart hook runs. Every session
note from 2026-09-20 on named standing this up by hand as its largest cost; the paragraph
below is what the script now does, kept because the day it is wrong you have to know what
it was aiming at.

**In Claude Code on the web, the "HomeApp" cloud environment runs `npm run setup` as its
setup script**, so a session started on it opens with dependencies, the Prisma client,
Postgres, `.env` and the browser already in place, and the SessionStart hook's check
should say so. A session on the "Default" environment still starts cold — pick HomeApp
when starting one. The script is the one line `if [ -d HomeApp ]; then (cd HomeApp && npm
run setup); fi`, so what setup does is still decided here, in the repo.

Integration and browser tests need the local Postgres: `npm run setup` starts a cluster it
finds stopped (or `docker start homehub-pg` where that container is how it was set up).
**On a machine whose cluster another project already uses**, setup would reset the
`postgres` password it does not own: give this repo a role of its own instead (`CREATE
ROLE homehub LOGIN SUPERUSER PASSWORD '…'`, `CREATE DATABASE homehub OWNER homehub`, as
the `postgres` system user) and write `.env` by hand; setup leaves an existing `.env` alone.

**Stopping a server from the Bash tool: `pkill -f "[n]ext dev"`, never `pkill -f "next dev"`.**
The pattern appears in the tool's own command line, so the unbracketed form kills the shell
running it and the command dies with exit 144. **A production server names itself `next-server`, not `next start`**, so
neither form finds one an interrupted e2e run left behind — and that orphan keeps its port
(3100 for worker 0), serving a `.next` that has since been rebuilt: every page is "HomeHub
could not load" and every test fails at once. `ps -eo pid,etime,args | grep [n]ext-server`
finds it. The same goes for `pgrep -f` in a wait loop
(`while pgrep -f dev-setup.mjs`): it matches its own shell and never ends.

**Deleting or renaming a component while `npm run dev` is running** leaves `.next` holding
the old import, and every page answers 500 naming the missing file. Stop the server,
`rm -rf .next`, start it again.

**A screenshot is two commands: `npm run db:demo`, then `npm run screenshot -- /path`.**
`db:demo` (`scripts/demo-seed.ts`, which runs `seedDemo` in `scripts/demo-household.ts`) migrates the dev database and makes a household worth
looking at — `flat` (English, lived in: lists with ticks, a grouped shopping list, tasks
overdue and due today, a week of dinners, a pantry with run-out, expiring and unsorted
entries, a streak), `da` (the same in Danish) and `empty` (members and nothing else) — with
Alex (admin) and Sam (member) in all three, password `demo-password`. It deletes and
remakes only its own homes and people, and refuses a database not on this machine.
`screenshot` (`scripts/screenshot.ts`) needs `npm run dev` already running: it signs a
session with `.env`'s `AUTH_SECRET` (no login form), switches to `--home flat|da|empty`,
shoots each path at 390×844 into `screenshots/` (git-ignored), and prints the files (a page a fresh dev server has not compiled yet is given 30s and, if `networkidle` still times out, one more try). `--clip "<selector>"` shoots only the first element matching a CSS selector — one card rather than the page. **`--out` names a directory, not a file** — `--out x.png` makes a folder
called `x.png` in the checkout; leave it off, or point it inside `screenshots/`.
`--as sam`, `--full`, `--width`/`--height`, `--wait <ms>` and `--slow 0.1` (every animation
at a tenth of its speed, through CDP) cover the page; what a thumb does before the shot is
five repeatable steps, **run in the order typed**: `--press "<button name>"` (`--press
Menu` opens the tab bar's drawer; a three-dot menu's entries are found too, so `--press
"Actions for X" --press Edit` opens an edit sheet), `--tap "<text>"` (a chip, a row), `--fill
"<label>=<text>"` (by label, else placeholder), `--hold "<text>"` (press and hold — the
recipe list's choosing) and `--photo "<file input's label>"` (a picture drawn in the page
and chosen). A step naming something not there fails in 8s. **`--tap` matches an element's whole text exactly**, so a row whose name and date sit in two spans is tapped by one of the spans ("11. dec."), not by the name alone; and **in `--home da` the three dots are "Handlinger for X"**, not "Actions for X". `--press "Add to supplies"
--fill "Something you keep in=ris"` is the pantry's add sheet mid-typing. Anything still
beyond that is a throwaway that imports `scripts/demo-cast.ts` and copies
from `screenshot.ts`, put inside the checkout (from the scratchpad it cannot resolve
`@prisma/client`), run with `npx tsx --env-file=.env` (`tsx` does not read `.env` itself)
and deleted afterwards. A new kind of thing on screen wants a row in
`demo-household.ts`, so the next session finds it there.
It hides Next's dev overlay ("1 Issue"), which otherwise sits over the tab bar in every
phone shot — a hydration warning between `SnackbarProvider` and `KitchenProvider` that
predates the nav. Facts a hand-written seed still needs: a `List`'s name is `title`;
`HomeTheme` is `SLATE`, `OCEAN`, `INDIGO`, `VIOLET`, `PLUM`, `PINK`, `SAND` — there is no green; a
user's homes are `memberships: { create: … }` and the pointer `activeHome`; a script with
top-level `await` must be `.mts`, because `tsx` compiles a `.ts` as CommonJS here.
`PantryCategory` is `SPICES`, `OIL_VINEGAR`, `SAUCES`, `BAKING`, `DRY_GOODS`, `TINS_JARS`,
`FRIDGE`, `FREEZER`, `DRINKS`, `BABY`, `BATHROOM`, `CLEANING`, `OTHER` — the label "Pasta, rice & grains" is
`DRY_GOODS`. **To screenshot a picture being chosen**, `--photo` does it: there is no image file in the
repo and no PIL in the container, so it draws one in the page (`canvas.toDataURL`) and
hands its bytes to `setInputFiles({ name, mimeType, buffer })` — copy that for an e2e spec. A row's three dots are the
button named "Actions for <name>", clickable once it carries `data-ready` (`"true"` — React
writes a boolean `data-*` as the word, so `toHaveAttribute("data-ready", "")` never passes).
`ItemMenu`'s `label` is the thing's *name*: it adds "Actions for" itself, so handing it a
phrase that already says so reads "Actions for Actions for …".

**Restart `npm run dev` after `prisma generate`.** A dev server already running keeps the
client it loaded, so a column added to the schema reads as `undefined` — a new boolean is
simply false and the page draws the old behaviour with no error anywhere. **And after
anything that builds into `.next`** — `npm run e2e:build`, or a push whose pre-push hook
runs the browser suite — a running dev server answers every action with `Cannot read
properties of undefined (reading 'call')`: stop it, `rm -rf .next`, start it again.

**In a bare container with no Docker daemon** (a fresh Claude Code on the web sandbox),
there is usually a stopped `pg_lsclusters`-managed cluster already on disk instead:
`service postgresql start`, then point `DATABASE_URL`/`DIRECT_URL` at it (`ALTER USER
postgres WITH PASSWORD ...` first, since a bare cluster has none). It can stop again
mid-session with no warning; if every integration test starts failing to connect, check
`pg_lsclusters` before anything else — or just run `npm run setup` again, which starts a
cluster it finds stopped and says so. Such a container's `/opt/pw-browsers` also ships
whatever Chromium revision was baked into its image, which drifts behind the revision
`@playwright/test` wants as the lockfile moves — Playwright then refuses to launch at all.
Symlinking only the top-level `chromium-<old>` directory to `chromium-<wanted>` is not
enough: the internal layout can change between revisions (`chrome-linux/headless_shell`
became `chrome-headless-shell-linux64/chrome-headless-shell` between 1194 and 1243).
Mirror the whole tree with per-file symlinks under the revision directory name Playwright
actually asks for, for both `chromium-<rev>` and `chromium_headless_shell-<rev>`. **Which
revision Playwright wants is asked of Playwright** (`playwright install --dry-run` names
the directory it will look in and the archive it would have unpacked there) rather than
written down, because it moves with every lockfile bump. **Such a container's e2e run also
drops one random, unrelated test more often than not** — the full suite runs Playwright's
default worker count against 4 CPUs, and a different single spec times out on each attempt
(a sheet's own close animation, a link click, a validation toast — never the same one
twice, and never anything the diff under test touched). Before treating a lone failure as a
real regression, re-run just that spec alone (`npx playwright test <file> -g "<test
name>"`): it passes in a couple of seconds when it was contention, and that is cheaper than
re-running the whole suite on a guess. **The pre-push hook runs the same full suite, so a push failed
the same way** — until `e2eWorkerCount` (`e2e/helpers/servers.ts`) started answering **1
wherever `CLAUDE_CODE_REMOTE=true`**, which every cloud container sets. 4, 3 and 2 workers
each dropped a different test there; 1 passed the whole suite (374 in 2027-01) in about 12 minutes, which beats a
failed push and a second run. `E2E_WORKERS` still overrides it either way, and
`tests/unit/e2e-workers.test.ts` holds the rule. **Run a push from a cloud container in the
background**: with the browser suite it outlasts a single 10-minute tool call. (`ai-wait.spec.ts`, the one named most often, was
not contention but a service worker race — see `ROUTES_REQUESTS` under *Tests gate
everything* — and is fixed.)

## Conventions that are not optional

**Most of the rules below are one rule.** A flag beside `intervalDays`, a counter beside a
snooze, a second reader beside the importer, a cooking copy of the steps beside the
reading copy — each is refused for the same reason, and the section refusing it states the
conclusion rather than the test. The test, when you are about to add something that
overlaps what is already stored, is: **what question does this answer, and is anything else
already answering it?** Two things answering one question will disagree eventually, and the
one that disagrees quietly is the one every reader is then wrong about. Two things
answering *different* questions are fine however similar they look — `prepareCookSteps`
sits beside `normalizeRecipe` for exactly that reason, and the difference is spelled out
where it does.


### A person belongs to homes, and reads one of them

`HomeMember` is the belonging: one row per person per home, carrying what they may do
**there**. Somebody in three homes has three of them, and is an admin in exactly the ones
that say so — running the flat is no licence over the summer house. `User.role` answers
only the remaining question, whether they look after the whole installation
(`PlatformRole`), because that one is not about any home.

`User.activeHomeId` is which of their homes is on screen and nothing more. It is a
pointer into the set, never the set itself, so **what somebody may reach is answered from
`user.homes`** — `canAccessHome` and `canAdministerHome` in `src/lib/access.ts` do exactly
that. Asking the active home instead answers "the one they happen to have open", which
looks like the same question and refuses the two homes they merely do not have open.

It is held loosely on purpose: a membership can be revoked while its owner is reading
somewhere else, so `getCurrentUser` checks it against the memberships and falls back to
the first home they joined. It writes nothing back — a page render is no place to start
correcting the database, and the next switch fixes it anyway.

Switching is `switchHome`, which moves the pointer and grants nothing. The header's name
becomes a menu once there is more than one to go to, `/homes` lists them, and that page is
also where somebody with no home at all is sent, because it is the only page with
anything to tell them.

### The tab bar is Home, two pins, the "+" and Menu

A phone's bar has five places: **Home · pin · "+" · pin · Menu**. Home and the "+" are
always there; the two pins are the person's own, and Menu opens the side menu
(`HomePanel`), whose top is every other tab, pinned or not, where the pins are chosen
(`NavPins`, also on `/profile`). The tabs, where
each lives and the rules are `src/lib/nav-tabs.ts` (plain data, unit-tested); the icons
are `nav-items.tsx`. A new tab is a key in `TAB_KEYS`, its paths in `TAB_PATHS_BY_KEY`,
its icon, its `APP.nav` label — and `PINNABLE_TABS` if it may go in the bar.

- **`User.navPins` is the person's, not the home's**, and is read only through
  `readPins`: unknown or repeated keys are dropped and a short list is filled from
  `DEFAULT_PINS`, so empty means "the defaults" and the bar always has exactly two.
- **Which place is lit is `litPlace`**: Home, a pinned tab on any of its pages, and
  otherwise **Menu** — a tab not in the bar and every page outside the tabs (Settings,
  Profile) are reached from there. While the side menu is open, Menu is lit.
- **Pins are chosen by dragging** (`dropPin`, dnd-kit in `nav-pins.tsx`): a tab dropped
  on a place takes it and the one there drops down among the others; the two places
  dropped on each other swap. The place is the one under the finger (`pointerWithin`), so
  nothing is replaced that was not pointed at. The grip is the only handle; the row's
  name stays a link. `e2e/nav-pins.spec.ts`' `drag` scrolls the grip into view first —
  a mouse off screen only selects text.
- The desktop header (`NavLinks`) draws every tab. `TAB_PATHS` for `pageMotion` is the
  fixed menu order, not the person's bar, so a page comes in from the same side for
  everybody.
- **A browser test that walks the phone's tab bar uses Food or Lists** — the defaults.
  Tasks is reached through the menu now.

### A home switches off the parts of the app it does not use

A module is a tab beside Home (`MODULES` in `src/lib/modules.ts`: food, lists, tasks, baby,
wardrobe, knitting), or the pantry, which is a part of the lists (`PART_OF`: off whenever
they are), switched by the home's admins on `/settings/modules`
(`ModuleSwitches`, `setHomeModule`).

- **What is stored is what is *off*** (`Home.hiddenModules`), so a home that never chose has
  everything and a new tab arrives switched on. **Off hides and never deletes**, and it is
  no permission — actions do not ask it.
- **It is asked through `user.modules` on the server and `useModules()` in the client.**
  The tabs, the pins (`readPins` takes what is available), the "+" drawer, the section
  pill, the pantry in the side menu, the tiles (`tileIsOn`), the dashboard's blocks, "Add to
  list", the reminder job and the share notification all do. **Something new that shows or
  links to another module's things asks too.**
- **A pantry switched off answers for nothing** (`src/lib/pantry-stock.ts`): a recipe's lines
  all go on the list and nothing is counted down.
- **With the pantry off and exactly one list, `/lists` is that list** (a redirect), except
  for `?new`, which wants the page's "+". The back arrow asks for `/lists?up`, which goes on
  to the dashboard rather than back into the list, and `sw.js` opens the one kept list when
  `/lists` is asked for offline.
- **Every path of a module has a `layout.tsx` made by `moduleLayout(key)`**, which says the
  module is off where an old link lands; `tests/unit/modules.test.ts` fails on a tab's path
  without one. Settings keeps showing everything.

### Administration is two different things, in two different places

**Admin** is the super admin's alone, and it is the last place in the side menu
(`HomeMenuInfo`'s `showAdmin`), not a tab: `/admin` holds the installation — **System**
(how the deployment itself is doing) and **Homes** (create, switch into, delete). The tab
bar is the household's pages, and a fifth tab for one person crowded the "+" out of its
middle. `requireSuperAdmin` guards all three pages.

Running one household is not that. It is `/settings`, reached from the side menu, and it follows the home on screen rather than the person:
`canAdministerCurrentHome`. Somebody who runs the flat and merely lives in the summer
house is offered Settings in one and not the other, and a tab would have been a tab
leading to a page they cannot open half the time.

An action is gated the same way, and this is where it is easy to get wrong.
`requireAdmin` answers only "do they run *a* home" — it is the gate on being offered
administration at all, never the answer to whether *this* home is theirs. An action
given a home id checks that id with `assertHomeAdmin`; an action that takes its home
from the session instead (the recipe-category ones do) asks `canAdministerCurrentHome`.
**Never pair `requireAdmin` with the active home**: that combination reads as a check
and admits an admin of the flat to everything in the summer house.

**`/settings` is six tabs, each its own address** (`SETTINGS_TABS` in
`src/lib/settings-tabs.ts`): Home (`/settings` — the home card and Nemlig), Modules
(`/settings/modules`), People
(`/settings/members` — members and invites), Categories (`/settings/categories` — recipe
categories and pantry shelves), Done (`/settings/done`) and Status (`/settings/status` —
reminders, storage, AI spending). They are a row of `SECTIONS` in `section-tabs.tsx`, so
the pill, the sideways swipe and `pageMotion` are the recipes' and the lists' own; a pill
of more than three draws its words at `text-xs`, and a label longer than about nine
letters truncates at 390px — which is why the English is "People" and "Sorting". The
guard and the header are `settings/layout.tsx`, asked through `settingsHome()`
(`src/lib/settings-home.ts`, `cache`d), so a tab cannot forget the
`canAdministerHome` check. **An action that changes anything Settings draws revalidates
`revalidatePath("/settings", "layout")`**, never the bare path, which would refresh one tab
of six. Every tab's back arrow leads out of Settings (`backHref`), not to the first tab.

`/profile` is the third thing, and it belongs to nobody's home: a person's name,
password, picture and notifications, one page however many households they are in. It is
the picture (or a person's outline) at the right of the header, `ProfileLink`, and in the
side menu too, because that menu is "this home, and me in it".

**The home's picture and name at the left of the header go to the dashboard** (`HomeLink`),
as a logo goes to a site's front page, by the household's choice (2026-12-08). **Everything
else about this home and you is one side menu, `HomePanel`** (`src/components/home-menu.tsx`),
opened on a phone from the tab bar's **Menu**, with the tabs and the pins above the rest,
and on a desktop, which has no tab bar, from ☰ in the header (`HomeMenu`), without them.
There were two menus on a phone until 2026-12-27, both drawn as ☰; never add a second. It
holds, for everybody: the Pantry, Settings, Profile, (for the
super admin) Admin, the other homes, and **Log out** at the foot — the header carries no
Log out of its own, so a browser test opens the menu first (`openHomeMenu`, which presses
whichever of the two buttons is drawn). The pantry is
in it and is not administration: it is above Settings and drawn for every member, because
what the household has in the cupboard is everyday business rather than a setting (see
*The household has a cupboard*). The panel slides in from the right (`side-in`/`side-out`),
holds a history entry and the scroll lock like a sheet, and is portalled to `<body>`
because the header and the tab bar move with the scroll. The list of other homes appears inside it only
when there is more than one, because a chooser with a single choice is furniture.

### Somebody joins a home through a link, never an addressed code

An admin makes an `InviteLink` on Settings → Members, under "Invite someone" (`createInviteLink`, gated by
`assertHomeAdmin` on the form's `homeId`), choosing a lifetime and a number of people from
`src/lib/invite-link-options.ts`, and posts it wherever the household talks. It is the
same flow as the Swingkings app's, ported rather than shared.

- **Only the token's hash is stored** (`src/lib/invite-links.ts`), so the action hands the
  path back once in `ActionResult.note` and `ShareLink` puts the browser's origin in front.
- **A link carries no role**: everybody joins as `USER`, and an admin promotes them under
  Members. It is passed around rather than addressed, so a role on it would be a role for
  whoever it reached.
- **A place is taken only by `redeemInviteLink`**, whose `updateMany` matches only while
  `uses < maxUses` and unexpired, in the same transaction that makes the account and the
  membership — two people on the last place cannot both get in. Somebody already in the
  home uses no place and keeps their role. Opening `/join/<token>` takes nothing: chat
  apps fetch a link to draw its preview.
- `/join/<token>` speaks the **inviting home's** language and wears its colour, because
  there is no session to ask. Signed in, it is one press (`joinWithLinkAsMe`); signed out
  it is name, email, password (`joinWithLink`) — an email with an account must give that
  account's password. Accounts made are counted under `signup` (per address) and
  `join-link` (per link), wrong passwords under `join`. **Every password check goes
  through `takePasswordAttempt`** (`src/lib/rate-limit.ts`): the try is written *before*
  the password is looked at, so a burst sent at once cannot all read the same count, and
  it is counted per client and per account from anywhere (`ACCOUNT_MAX_ATTEMPTS` an hour,
  `join` sharing `login`'s). A right password calls `accepted()`.
- The demo household keeps one open link per home: `/join/demo-flat`, `/join/demo-da`,
  `/join/demo-empty` (`demoJoinToken`).

### A home is dressed in a colour, and it dresses the controls

`Home.theme` is one of a fixed set (`HomeTheme`), picked by that household's admins in the
Home card on `/settings`, and named in the header so nobody adds milk to the wrong list.

- **What each colour *is* lives in `globals.css` and nowhere else**, as a block of five
  variables per theme keyed by `[data-theme="NAME"]`. `src/lib/theme.ts` holds only what
  they are called, and `BAND`, which CSS cannot reach.
- **Anything showing a colour carries that home's `data-theme` and reads `var(--accent)`**,
  so it *is* the colour rather than a copy that drifts.
- **The attribute goes on `<html>`, set by the root layout from the session.** Not on a
  wrapper inside the app: sheets and the three-dot panel are portalled into `<body>`.
- **`--band` is one literal (`#f3ebdf`, a warm linen), declared identically in every theme
  block, and opaque.** It does not follow the household. No theme block may bring back an
  `--accent-soft` of its own — that would be a second colour for the same strip. **The tab
  bar is the exception: it is pure white (`bg-[#ffffff]`)**, by the household's choice, and so is the manifest's
  `theme_color`, which an installed Android app paints the system's gesture bar under it
  with (read at install: a change wants the app reinstalled).
- **The colour dresses the controls and the household's own progress, never the meanings
  inside them.** Green is "added", red "about to be deleted", amber "overdue", in every
  home, and none of the themes is any of the three.
- **The charts' palette is fixed** (`--chart-recipes`, `--chart-lists`, `--chart-tasks`,
  `--chart-baby`, `--chart-wardrobe`, `--chart-knitting`, `--chart-rest`) and none of them is green, red or amber either. The exception is the
  super admin's across-homes ring, where a slice *is* a household and wears its `data-theme`.
- The app is laid out under the phone's bars (`viewportFit: "cover"`), so the header, the
  tab bar and `main` each pad past their own `env(safe-area-inset-*)`. Every inset is zero
  on a desktop, so getting one wrong is invisible in a browser and obvious on a phone.
- `THEME_FIELD` is optional in `updateHome`: a colour not mentioned is a colour left alone.

`tests/unit/theme.test.ts` reads the stylesheet and fails if a theme has no block, holds
the band's alpha as strictly as its hex, and holds all three insets together.
**Why each of these is the rule, and what broke before it was — five paragraphs of it — is
in [`docs/design/theme-and-frame.md`](docs/design/theme-and-frame.md).**

### A home should feel like somebody's home, not like an app

The screens used to read as a well-made admin tool: cold grey, the same empty grey tile
on every row, one voice for everything. What replaced that is a handful of rules, and each
one is a place a new screen inherits the warmth without anybody remembering to add it.

- **Every neutral is warm, and they are all `slate`.** `globals.css` redefines Tailwind's
  `slate` scale (and `white`, a card's cream, and `shadow-sm`) in its `@theme` block, so
  an ordinary `text-slate-500` comes out warm. **Never write `stone`, `zinc`, `gray` or
  `neutral`**: a screen in a second neutral family sits a shade colder than the rest.
  Each step keeps the contrast slate's own step had on white.
- **Titles wear the serif, labels do not.** `h1` and `.font-display` (the header's home
  name, a sheet's title) are Fraunces, vendored in `src/app/fonts` like Quicksand. The
  small uppercase section headings stay in Quicksand — a 12px serif in capitals reads as
  small print.
- **A list or a task has a face.** `emoji` on `List` and `Task` is the household's pick
  from `EMOJI_CHOICES` (`src/lib/emoji.ts`), and **null means "guess from the title"**,
  never a stored guess — `faceOf` is the one place a row becomes the face a tile draws,
  so renaming a list changes its face with it. `readEmojiChoice` reads the field the way
  `THEME_FIELD` is read: not mentioned is left alone, empty is null, and anything off the
  list is ignored rather than failing the save. `PhotoThumb` draws picture, else face,
  else the kind's glyph, and **both stand-ins sit on the home's own tint, never grey**.
- **A mark whose name is written beside it is decoration.** `PersonMark` without `what`
  is `aria-hidden` — a task tile's corner, whose badge already says "For Mo". With `what`
  it is the only statement of who, and reads it out.
- **The greeting and the line under it are decided, then worded.** `src/lib/greeting.ts`
  takes the clock as an argument and reads the household's zone. `dayLine` decides the
  situation first (tonight's dinner, else work due, else a quiet day) and only the wording
  rotates, **once a day and the same for everybody** — so it is never cheerful about three
  overdue jobs, and never a different sentence on every refresh. It shares one line with
  the streak, and the streak wins — except on the day a baby milestone turns a year or
  more (`memoryLine`, `src/lib/baby-milestones.ts`), which wins over both, by the
  household's choice: the header's height is the dashboard's first screen.
- **A set of alternative phrasings is keyed, not listed** (`DAY_LINE.calm.first`, not
  `[…]`): `tests/unit/language.test.ts` does not walk arrays, so a phrase in one would
  escape every check that holds the two languages together.
- **An empty screen gets a drawing** (`Illustration`, `EmptyState`'s `art`) — inline SVG
  in `--accent-text` on the home's tint, so it changes colour with the household.
- **Seasonal touches are off until a household's admins turn them on** (`Home.seasonal`,
  `src/lib/season.ts`): the season's mark beside the name, and a festive line on a quiet
  dashboard day — never on a day with work due. `seasonOn` takes the household's day, not
  an instant. The checkbox sends a hidden `"off"` before its `"on"` under the same name,
  because an unticked box says nothing and `updateHome` leaves an unmentioned field alone.
- **Movement that celebrates happens once**: the tick's pop, the day ring's hop when the
  day is done, the season's mark swinging in. Nothing in view loops.

**[`docs/design/warmth.md`](docs/design/warmth.md) has the reasoning.**

### A home is read in a language, and it dresses the words

`Home.language` is `HomeLanguage` — `EN` or `DA` — picked by that household's admins in the
same Home card on `/settings`, beside the colour. It decides three things: the words the app
speaks, the way a date is written, and **the language a recipe is read into on import** —
whichever language the source was written in, so the rule is "a home has a language" and
never "translate into Danish". `DEFAULT_LANGUAGE` is `EN`: every home that already exists
keeps the voice the app has always had.

**A phrase is its languages, written on one line.** `src/lib/copy/<area>.ts` — `app.ts`,
`pantry.ts`, `dates.ts`, `forms.ts`, `recipes.ts`, `settings.ts` and more as screens convert
— exports `Record<HomeLanguage, string>` constants (`Phrase`) or, for a sentence that counts
something, `Record<HomeLanguage, { one: string; other: string }>` (`Plural`). **Never an
English catalogue with a Danish file beside it**: written as one literal, the two halves
cannot be added in separate commits and cannot be reviewed apart, and a Danish half nobody
wrote is a compile error rather than a phrase that quietly stays English. Both languages
divide their plurals at one and nowhere else, so a `Plural` is two written-out forms and
nothing cleverer — Danish plurals are irregular per noun (dag/dage), which is why the
`count === 1 ? "" : "s"` idiom had to go everywhere it appeared.

**Phrases are values, not key strings** — `say(PANTRY.title)`, never `t("pantry.title")`. A
typo is a missing export, not a lookup that returns its own key at runtime, and the import
graph says which screens use which copy.

**`sayIn(language)` is curried the way `homeDb(homeId)` is curried**, in `src/lib/copy/say.ts`.
A page writes `const say = sayIn(user.homeLanguage)` beside its `const db = homeDb(user.homeId)`
and stops thinking about it. **A `src/lib` module never reaches for the catalogue — it takes
the language as an argument**, the same rule `homeDb(homeId)` and `dayWorkload(…, now)`
already follow: `pantryNote(covered, language)`, `dueLabel(dueAt, language, now)`. This is
what lets a lib module work identically whether it is called from a server page or, through
`useLanguage()` in `src/components/language-provider.tsx`, from a client component — there is
one API, `sayIn`, not a server `t()` and a client one.

**The same rule holds for a plain component with no `"use client"` of its own, and it is
easier to get wrong there than in `src/lib`.** A component like `AssigneeField` or
`AmountsField` carries no directive because it has no interactivity — but it is rendered
both as a child passed down from a server page (`/tasks`, `/lists`) *and* from inside an
already-client component (`list-directory.tsx`). `useContext` only resolves on the client
side of a boundary, and a component with no boundary of its own runs wherever its caller
does — so calling `useLanguage()` inside one crashes the instant a server page renders it
directly, while the exact same component rendered from a client parent works, which is
what makes it easy to ship and only fail in the one shape nobody happened to test. **Such
a component takes `language` as a prop, like `repeatLabel` and `dueLabel` do**, and its
caller supplies it — `user.homeLanguage` from a server page, `useLanguage()` from a client
one — rather than the component reaching for the context itself.

**Interpolation is `{name}` and a `String.replace`**, and the type makes a phrase with slots
impossible to say without filling them — an unfilled `{n}` reading as literal characters on a
phone is the one i18n bug that looks like bad data rather than a bug. **A conjunction is never
a phrase of its own**: `AND = { EN: "and", DA: "og" }` glued on with `+` is a word with no
sentence round it, so `PANTRY.lastTwo` ("{most} and {last}") is the shape and `namesInWords`
in `src/lib/pantry.ts` fills it — that is the hardest sentence in the app and the one every
other phrase's shape follows.

**Dates go through the same machine/person split as `src/lib/time.ts`** (below): `readInZone`
and `readDayInZone` take a `Phrase` pattern and a language, because a pattern can hold words —
`"d MMM 'at' HH:mm"` is English sitting inside what looks like a format. `formatInZone` and
`formatDayInZone` stay locale-free on purpose, because what they write is a database key
(`ClearedWeek.week`, a date input's value) that a locale would stop matching.

**The prompt owns the prose; `renderIngredient` owns the unit token.** `languageRules(language)`
in `src/lib/ingredient-line.ts` — handed to **both** model calls, the importer's and the
save's — tells the model to write the whole recipe (title, ingredients, steps, `reviewReason`)
in the household's language, translating where it is in the other one. **That includes a
recipe typed by hand**: every recipe is read before it is stored, so every one ends up in its home's
language, however it arrived. Which *word* a unit is spelled with is decided afterwards,
deterministically, by `SAME_MEASURE` (`tsp`↔`tsk`, `tbsp`↔`spsk`, and so on) — never by the
model, because a spelling has one right answer. Converting a cup, an ounce or a pound to
metric is a different question — how a metric kitchen measures *this* ingredient — and that
one is the reader's, told to it in `ingredientRules`. `formatAmount` writes the decimal the
household's own language does — a comma in Danish, a point in English.

**Switching changes only what happens next.** Stored recipes, pantry entries, list items and
tasks are left exactly as they are; nothing is migrated, and nothing is re-read through the
model. The picker says so underneath itself.

**The push notification reads a home's language with no session at all**: the reminder job
(`src/app/api/cron/reminders/route.ts`) fetches each due task's home alongside its members and
says the title in that home's language, because a person in two homes hears about each in
that home's own voice. `public/sw.js`'s offline page and push fallback do the same from a
small hand-written dictionary — plain JS outside the bundle, with no build step to import a
catalogue through — kept current by `OfflineSupport` posting the language to the worker on
every load, which also drops the worker's kept pages when it has changed: a page kept offline
was rendered in whatever language was current then, and serving it back after a switch would
answer in the language the household just left.

`tests/unit/language.test.ts` walks every file under `src/lib/copy/` — never a list of its
own — and holds four things no compiler checks: every phrase says something in every
language, the two languages ask for the same slots, a plural's two forms agree with each
other, and a phrase of more than one word is not identical between the languages, which is
the signature of English pasted into the Danish slot to make it compile. **The word count
strips `{slots}` first** — a slot holds a number or a name, never a word the household
wrote, so `"{min} min"` is one word ("min") and not two, the same reasoning that exempts a
single word like "OK". A phrase that still coincides with more than one real word in it
(`"Under {min} min"`, since "under" and "min" both happen to spell the same in Danish) is
not a bug in the test: reword the Danish until it says something a Dane would not mistake
for the English, the way `underMin` became "Op til {min} min" rather than "Under {min} min".
`tests/unit/untranslated.test.ts` is the other half: it walks `src/app` and
`src/components` for a sentence written outside the catalogue — a quoted string of two
words or more, or a JSX text node — and an exception is an entry in its `ALLOWED`, with
the reason beside it. **"Too long" is said by `readForm`**, from the zod issue's own
`maximum`, and never by a `.max()`: the ceilings live in helpers built at module scope,
where there is no household to ask.
**[`docs/design/language.md`](docs/design/language.md) has the reasoning.**

### Home-scoped data goes through `homeDb`

```ts
const lists = await homeDb(user.homeId).list.findMany({ orderBy: { createdAt: "desc" } });
```

`src/lib/home-db.ts` carries the home into every query against a home-scoped model —
e.g. List, Task, Recipe, PantryItem, MealPlan, HomeMember, Photo; the rest are read from
the schema, every model with a `homeId` column — and stamps it onto anything created. A query that forgets the home returns nothing rather than another
household's rows.

**Never hand-write `where: { homeId }` in a page or component.** A lint rule rejects
`prisma.list` and friends there, and the home-scoped models in `src/app/actions` too —
where a finder looks a record up across all the caller's homes (`homeScoped`) or a batch
transaction needs the base client, the line carries an `eslint-disable-next-line` saying
why. Use `prisma` directly only where crossing homes is the
point — the reminder job, the super admin's system view — and say so in a comment.

**User is not home-scoped, and `homeDb` refuses it** along with `ListItem`,
`ListItemSource` and `RecipeCategoryLink`. None of the four carries a
`homeId`, so scoping would pass the query straight through — and `homeDb(id).user.findMany()`, which used to
mean "this home's people", would now hand back every account on the installation. A
household's roster is `homeDb(id).homeMember.findMany({ include: { user: … } })`, and a
list's items are an `include` on a list query that went through `homeDb`.

Being refused is the point, and the refusal is the whole protection: a model that reads
as though it belongs to a home but carries no `homeId` would be passed through
*unscoped*. `ListItem` was in exactly that position and `homeDb(id).listItem.findMany()`
returned every household's shopping.

So `home-db.ts` no longer keeps a list of what to scope. **Which models carry a home is
read from the schema** — a model has a `homeId` column or it does not, and Prisma
already knows — so that half can no longer drift. What remains by hand is `NO_HOME_ID`,
the judgement the column cannot express: of the models with no `homeId`, which read as
though they belong to a home (`refuse: true`) and which genuinely have nothing to do
with one (`refuse: false`).

**A model in neither is an error, not a default.** Adding one to the schema without
classifying it fails `tests/unit/home-scoping.test.ts` — no database, seconds, naming
the model and the decision — rather than silently returning another household's rows at
the first query. That test walks the schema rather than a list of its own, which is what
stops the list and the schema parting company again.

**An ingredient line is a contract, not free text.** `shoppingText`, `pantryKey`,
`writeRecipesToList` and `staplesOf` all take one apart, so anything writing one honours
the format `renderIngredient` writes — see *Every ingredient line is an amount, a unit and
the thing bought* below and [`docs/design/recipes.md`](docs/design/recipes.md). Action mode's breakdown sidesteps it
by storing positions and never a line of its own.

**Every table is closed to Supabase's Data API, and a new one has to be closed too.**
Production's Postgres is a Supabase project, which serves `public` to anybody holding the
publishable key — which `/api/realtime/token` hands to every phone. Row-level security
with no policy is what keeps the tables Prisma's alone (Prisma connects as their owner, so
it is unaffected). Prisma creates a table with RLS off, so **a migration that adds a table
ends with `ALTER TABLE "X" ENABLE ROW LEVEL SECURITY;`** — `tests/integration/rls.test.ts`
reads the migrated database and names any table without it.

**The lint rule rejecting `prisma.list` in pages reads the home-scoped models from
`schema.prisma`**, like `homeDb` does. ESLint's flat config does **not** merge a rule's
options across blocks — a later block setting `no-restricted-syntax` replaces the earlier
one for every file both match — so any block that sets it spreads `TENANCY` first.
`tests/unit/lint-rules.test.ts` lints a line as a page and asks for the error.

**A person's own things go through `ownDb(userId)`** (`src/lib/own-db.ts`), the same
shape over `ownerId`: a wardrobe is whoever wears it, whichever home is on screen,
and knitting (projects, their yarn, needles, counters and the counters' log) is whoever
knits it.
`homeDb` refuses such a model (`refuse: true` in `NO_HOME_ID`), a lint rule rejects
`prisma.wardrobeItem` in pages and actions, and `tests/unit/own-db.test.ts` fails if a
model gains an `ownerId` without being listed in `OWNED_MODELS`. A picture on one is
still a `Photo`, filed under the home on screen when it was chosen, like an avatar — so
it is discarded through its own home, found by id, not through the one on screen.
**Every relation that can hold a `Photo` must be in `sweepUnclaimedPhotos`' `where`**,
or its pictures are deleted an hour after they were chosen;
`tests/unit/photo-sweep.test.ts` walks the schema for it.

Permission checks live separately in `src/lib/access.ts`; `homeScoped` in
`src/lib/scoped.ts` fetches a single record and asserts access. `homeDb` does not replace
those — it removes the chance to ask the wrong question.

### A knitting pattern is a PDF kept in parts, and read with a mark on the line

`KnitPattern` is a person's own PDF (`ownDb`), its bytes in `KnitPatternPart` rows of
`PART_BYTES` (3 MB, `src/lib/knit-pattern.ts`), because **Vercel refuses a request or a
response over 4.5 MB** and a designer's pattern is often more. The browser opens one with
`startKnitPattern`, sends each part to `/api/knit-patterns/<id>/<part>` (which measures it
and checks the first for `%PDF-`), and closes it with `finishKnitPattern`; nothing serves
an unfinished pattern, and one left unfinished for an hour is swept by the next start. A
person keeps at most `MAX_PATTERNS_BYTES` (300 MB) of them, since the database is every
household's. A finished pattern's parts are immutable and served `private, immutable` for a year, which is
what lets a pattern opened once open again at the needles with no signal.

- **The reader is pdf.js** (`KnitPatternReader`), its worker loaded with `new URL(…,
  import.meta.url)`. Pages are boxes of their size at once and a canvas only while near the
  screen, held under `canvasScale`'s pixel cap — an iPhone draws nothing past ~16.7 million
  pixels, with no error.
- **The mark is the project's** (`KnitProject.markPage`/`markY`, a page and a share of its
  height), not the pattern's: the same hat knitted twice is two places in one PDF. Opened
  from `/patterns/<id>` there is no project and so no mark. A mark is kept in
  `localStorage` until the server has it, and changing a project's pattern clears it.
- **`KnitPatternYarn` is what the pattern calls for** (name and the pattern's own amount,
  free text since sizes make it a range), optional, typed with the PDF or later.
  `KnitYarn` is what was bought for one project, with a price — the two answer different
  questions.
- **Sharing from another app is Android only**: `share_target` in the manifest posts to
  `/patterns/share/receive`, and `public/sw.js` answers that POST itself, keeping the file
  in `homehub-shared-v1` for `/patterns/share` to upload in parts — the POST would
  otherwise hit the 4.5 MB limit. An iPhone's home-screen app cannot be a share target, so
  "Choose a PDF" (a file input, which opens Files and Downloads) is the way in everywhere.
  The route behind the worker only redirects to `?missed=1`. A manifest change reaches an
  installed Android app only when Chrome refreshes its WebAPK, which can take days.
- **What a project cost beside its yarn is `KnitCost`, one row per thing** (buttons, the
  pattern, a yarn winder) with its name and its øre — never a sum column beside the rows;
  `projectCost` adds them up. The old `otherCost` was moved into a row named "Andet"/"Other".
- `scripts/simple-pdf.ts` writes a real PDF by hand (no PDF tool in the container); the
  demo seed and `e2e/knitting.spec.ts` both use it.
- **A pattern can be read into steps** (`KnitPattern.reading`, the fifth model reader,
  `src/lib/knit-read.ts`): **the PDF itself is sent** as a document — a size table and a
  chart are pages, not text — from a route of its own (`/api/knit-patterns/<id>/read`,
  `maxDuration` 300, one attempt), because a whole pattern's answer outruns the 60s every
  page has. Derived and never typed, like `cookSteps`; read only through `readKnitReading`.
- **A step keeps its text once, with a slot (`{0}`) per number that differs by size**, and
  the numbers beside it, one per size (`src/lib/knit-reading.ts`). `stepText` fills them
  for the project's `size` (no size: "6 (7) 7", the pattern's way), and `stepCount` is the
  number a step is counted to — a counter made from a step (`countKnitStep`) carries its
  `step` and that target, and moves with the size. **Reading again, or changing the
  project's pattern, lets go of everything pointing into the old steps**: size, step, and
  a step counter's `step` (its count stays). Steps are in the pattern's own language and
  abbreviations — never translated.
- **The reading also carries the pattern's needles, gauge and own abbreviation list.**
  `fillProjectNeedles` writes the needles onto every project of the pattern **that has
  none** — a needle typed or changed for a different gauge is never put back beside — and
  "A size smaller/larger" (`shiftKnitNeedles`, `NEEDLE_STEPS`) moves all of a project's at
  once. A note per step is `KnitStepNote` (one per project and step); reading again or
  changing the pattern deletes them with the step.
- **An abbreviation in a step is pressed to be explained** (`KnitStepText`,
  `splitAbbreviations` in `src/lib/knit-glossary.ts`): the knitter's own
  (`KnitAbbreviation`, `/knitting/abbreviations`) win, then the built-in glossary in the
  household's language (`src/lib/copy/knit-abbreviations.ts`), then the pattern's printed
  list. **There are two built-in glossaries**, Danish and English patterns, because "sm" is
  "sammen" in one and "slip marker" in the other; `patternTongue` picks by counting each
  language's common words. A whole word only, so "m" is never found in "cm".
- **The yarn stash is `KnitStashYarn`** (`/yarn`), and "What can I knit?" is arithmetic
  (`answerPattern`, `src/lib/knit-stash.ts`): each `KnitPatternYarn` line's free-text
  amount read per size (skeins, grams or metres), matched by whole words to a colour of a
  yarn kept, one colour per line. A weight against skeins whose band gives no weight is
  "cannot tell", never a guess. **A remnant is `restGrams`**, weighed, beside the whole
  `skeins` (0 skeins and a rest is yarn left, not "used up"); it counts as its share of a
  skein where the band gives the skein's weight, and otherwise only against grams.
- **A yarn band is read from a photo** (`readYarnLabel`, `src/lib/yarn-label.ts`, the
  sixth model reader, through `/api/yarn-label`): the picture is shrunk in the browser,
  measured again on arrival and never stored, and `YarnLabelScan` fills only the fields
  the band answered, in whatever form it sits in. Rate-limited as `"yarn-label"`.
- **`ownDb` scopes `createMany` (every row stamped) and `upsert`** (found among the
  owner's rows, created as theirs) besides the plain operations; anything else throws.
- **The dashboard's "knit" tile** is the counter counted on last in an unfinished project,
  with +1 through `setKnitCount` — the same press the count page sends.

### A task is one of two things, and `intervalDays` is which

`null` is a one-off — done once and finished — and a number of days is the recurring
kind, which books itself in again each time it is completed. There is no third column
saying which: a flag beside the interval would be a second answer to the same question,
and the one that quietly disagrees is the one every list is then wrong about.

So "finished" means a one-off with `lastCompletedAt` set, and a recurring task is never
finished however many times it has been done. `FINISHED` and `UNFINISHED` in
`src/lib/tasks.ts` are that sentence as a `where` clause — **every query that means
"still to do" uses one of them**: the tasks page, the dashboard, the reminder job, the
overdue counts. A finished one-off keeps the date it was due, which is in the past for
ever, so a query that forgets reminds the household about it every morning until
somebody deletes it.

`UNFINISHED` is written as `{ NOT: FINISHED }` rather than the `OR` it is equivalent to,
because callers spread it beside clauses of their own and the reminder job already has
an `OR`. One key cannot collide; an `OR` would silently replace theirs.

**"Not today" is one press, and it writes one column.** `snoozeTask` moves `nextDueAt`
to tomorrow morning and touches nothing else: the interval stays, `lastCompletedAt`
stays, and nothing records that the task was put off — a task deferred three times is
still a task nobody has done, which is what its due date already says. A counter beside
it would be a second answer to the same question, the way a flag beside the interval
would be. `lastNotifiedAt` is left alone too, because it is the reminder job's own
bookkeeping: clearing it asks for a second push today about the very thing somebody has
just said they are not doing today, and tomorrow's run is past the job's cutoff anyway.

It is offered only where "not today" could mean anything — `isSnoozable`, which is a
task due today or overdue and not a finished one-off. On something due next week,
snoozing to tomorrow would be pulling it *forward*, so the button is not drawn; the
action guards the same case from the other side by never moving a date earlier than it
already is, because a card left open on a phone overnight is a card offering yesterday's
answer. **It lives on the task's own page and nowhere else** — a secondary button under
"Mark done", set apart rather than beside it at the same size, because two buttons the
same size next to each other is how a job gets marked done by a thumb aiming at "later".

**A task is one row, wherever it is listed, and the row is a way into its own page.**
`TaskRow` in `src/components/task-row.tsx` draws it on `/tasks` and on the dashboard alike:
picture, name, and one line of due · rhythm · who, with Done beside it as a sibling of the
link (a link cannot hold a button). **A task row has no three dots**, by the household's
choice — the one exception to *Editing and deleting live behind the three dots*: edit,
delete and snooze are on `/tasks/[id]`, which is also where the notes, the history and
the picture at size live. The row carries only what somebody scanning the list decides on. A task deleted from its own
page lands back on `/tasks` (`deleteTask` redirects), and `refreshTaskViews` revalidates
the `/tasks` *layout* so the page under it is refreshed too.

**"Analyse" on `/tasks` is arithmetic, not a model** (`analyseBalance` in
`src/lib/task-balance.ts`, `TaskBalance` in `src/components/task-balance.tsx`). Every
recurring task's next four weeks are known exactly from `nextDueAt` and `intervalDays`, so
the page lays them out per day (overdue counts on today), then gives **every** movable job
its best day — up to `MAX_SHIFT_DAYS` (7, by the household's choice) either way, worked
out by turns (each job takes the day that lowers the sum of squares most, repeated until
nobody moves; a tie keeps it where it is) — and, where one member's name is on two or
more jobs a week more than another's, one job to hand over. The sheet lists the moves
first and the jobs best left alone after them ("Stays on …"). Daily, one-off and overdue
jobs are never moved, never before today, and a move must keep a job in the window as
often as it was. **Nothing changes until a suggestion is pressed**: `shiftTaskDue` (one
row's Move, naming the day it moves *from* — nothing happens if the task is no longer
due then), `shiftTasksDue` ("Move all", the same check per `taskId|from|to`) and
`reassignTask`; the page then works the analysis out again.

**Who pressed Done is `TaskCompletion`, one row per press**, written by `completeTask` in
the same transaction as `lastCompletedAt`; `reopenTask` deletes the newest row for that
task, because the press it undoes never happened. It answers a question `lastCompletedAt`
cannot (*who*), and is never read for "is it finished". It keeps the task's `title` at the
press and goes `SetNull` on both the task and the person, so deleting a finished one-off or
a member leaving does not take the household's work with it. Settings' Done tab
(`src/lib/task-credit.ts`) counts the last `CREDIT_DAYS` per member — members who did none
included, people who left as one row — and lists the latest presses.

Which kind is being written is submitted in its own field (`REPEAT_FIELD`), never
inferred from a blank interval — a number that failed to arrive would otherwise turn a
recurring task into a one-off with nobody saying so. A form that does not mention it is
read as recurring, which is what every task was before one-offs existed.

### A household on holiday is one date, and coming home is the same date

`Home.homeAgainOn` is the day the household is home again ("yyyy-MM-dd", the home's zone),
booked on `/tasks` by its admins ("Holiday", `startHoliday`) — and nothing else.
`holidayState` (`src/lib/holiday.ts`) reads it: before the day the home is **away** — the
reminder job skips it (`notAwayOn`) and the dashboard draws no due tasks and no day ring,
just "Enjoy the holiday" under the greeting and, with no dinner planned either, the
`HolidayCard` in place of "Nothing needs doing"; from the day, for `HOMECOMING_DAYS`, it is
**back**, and `HolidayCard` offers the overdue recurring jobs spread over the first week
(`spreadAfterHoliday`, sent through the analysis's own `shiftTasksDue`) or "No thanks"
(`dismissHomecoming`, anybody, clears the date). **No flag beside the date**: a holiday
ends by itself, so nobody can forget to switch the reminders back on. "We are home"
(`endHoliday`) sets the date to today, which is a homecoming like any other. A holiday
hides tasks and never moves one; one-offs are never spread.

### Dates go through `src/lib/time.ts`

The household runs on one clock (`TIME_ZONE`, currently `Europe/Copenhagen`), never the
server's. Use `dueAtOn`, `dueAtDaysFrom`, `formatInZone`, `calendarDaysBetween`.

Never `new Date(...)` arithmetic, `getHours()`, or `toDateString()` for anything a person
sees. Those read the server's clock, which is UTC in production and something else on a
laptop — the same input then means different things in different places. Both test suites
run with `TZ=UTC` so this fails on the machine that wrote it rather than in CI.

**`formatInZone` and `formatDayInZone` are machine-only, deliberately with no locale.**
What they write is read back — a date input's value, `ClearedWeek.week`, two calls compared
to decide a week's range — and a locale would stop the result matching the rows written
before a home switched language. **A person reads `readInZone` / `readDayInZone` instead**,
which take a language and a pattern written as a `Phrase` rather than a bare string, because
a pattern can hold words a locale alone would not translate (`"d MMM 'at' HH:mm"`).

### Pictures are shrunk in the browser, and checked again on arrival

A home, list, task, recipe and pantry entry can each carry one `Photo`, whose bytes live in Postgres.
`src/lib/downscale.ts` runs in the browser: it decodes what was picked, applies the EXIF
rotation, and redraws it at `MAX_EDGE` and `THUMB_EDGE`, so a phone photo never travels.
`src/lib/photo-file.ts` then reads the format and dimensions out of the bytes that arrive —
never out of the request's `Content-Type` — and refuses anything past the limits.

Never trust the browser's side of that. It is there so the upload is small, not so the
server can skip measuring.

Pictures upload to `/api/photos` the moment one is chosen; the form carries only the id, in
the field `PHOTO_FIELD`. Actions read it with `readPhotoChoice`, which looks it up through
`homeDb` — so another home's id is simply not found. An action that replaces or clears a
picture calls `discardReplaced`, and one that deletes the thing holding it calls
`discardPhoto`: nothing else can be pointing at it. An upload whose form was abandoned is
swept up by the next upload from that home.

Pages read `photoId` and nothing else. **Never `include: { photo: true }`** — that pulls
both copies of the bytes into a page that only needs a URL.

A person's own picture is the one that does not fit: `User` is not home-scoped and a
`Photo` is, so an avatar is filed under whichever home they were reading when they chose
it. Two things follow, and both are load-bearing. `Photo.users` exists so the sweep does
not take an avatar for an upload nobody finished and delete it an hour later. And
`/api/photos/<id>` serves a picture somebody is using as their own to anyone who shares a
home with them, wherever it happens to be filed — otherwise a housemate met in a second
home would see a broken image.

### How much room a household takes is measured by Postgres, not counted up here

`src/lib/storage.ts` answers "how big is this home", in raw SQL because `pg_column_size` is
the only thing that knows what a row actually occupies.

- **A whole row (`t.*`) for everything except `Photo`, whose two blobs are measured column
  by column.** `pg_column_size(p.*)` builds the composite and so fetches every picture in
  the home through the connection in order to weigh it.
- **A picture counts towards the thing showing it**, which is why the slices are the
  modules (the pantry among the lists) and not Photos. What is left over is `rest`.
- **A wardrobe and knitting are a person's (`ownerId`), charged to the first home they
  joined** — one home each, so the homes add up to the installation. A new table with a
  `homeId` or `ownerId` goes in the union; `tests/unit/storage.test.ts` names one left out.
- The home is bound into the query rather than carried by `homeDb`, which scopes Prisma's
  model calls and has nothing to say about raw SQL. `getInstallationStorage` names no home
  at all and is the super admin's alone.
- **A kind is a name in TypeScript and a colour in `globals.css`**, and only
  `tests/unit/storage.test.ts` holds the two together.

**[`docs/design/storage.md`](docs/design/storage.md) has the reasoning.**

### Form actions report what happened

Actions that read user input take `(previous, formData)` and return `ActionResult`:

```ts
export async function createThing(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const form = readForm(schema, formData);
  if (!form.ok) return fail(form.error);
  ...
  return ok();
}
```

Validation uses Zod through `readForm` (`src/lib/form.ts`), so the wording a person sees
sits beside the field. **Never bail out with a bare `return`** — that closes the dialog as
though it saved. Actions that only act on an id (toggle, delete, complete) keep a plain
`(formData)` signature; there is nothing to report.

### Editing and deleting live behind the three dots

Every stored thing — a list, a recipe, a task, a home, a member, a category — carries its
edit and delete in a `ContextMenu`, opened by a button of three dots; `ItemMenu` is the
usual way in. **Never put a bare Delete button on a card.** **It opens a drawer**
(`Modal size="drawer"`, headed by the thing's name), by the household's choice
(2026-12-07) — not a panel pinned beside the dots. Choosing an entry that opens a sheet of
its own hands the history entry over: the drawer's deferred pop takes the new sheet's
entry and is swallowed, leaving one entry for whichever is open. **A closing `Modal` is
`aria-hidden`** (never `inert`: its backdrop must keep catching taps until it is gone), so the drawer sliding away is never a second `dialog` beside
the Edit sheet it handed over to. The header's home menu is a side panel, not a context
menu, and stays one.

**An entry in `extraItems` cannot own a sheet**: the panel unmounts once it has closed and
takes the sheet with it a moment after it opened. Draw the sheet beside `ItemMenu`, the way
`ListMenu` (`src/components/list-menu.tsx`, a list's "Duplicate") does.

**[`docs/design/ui-patterns.md`](docs/design/ui-patterns.md) says why.**

### A recipe is filed under one category or several

`RecipeCategoryLink` is the pairing, and a recipe has at least one.

- The picker sends one `CATEGORY_FIELD` entry per box ticked, so it is read with
  `readCategoryChoice` rather than through the schema: `readForm` builds its object with
  `Object.fromEntries`, which keeps only the last of a repeated field.
- An action checks every chosen id through `homeDb`, and **a recipe left under no heading is
  refused** — it would be saved and then not appear on the page that lists the recipes.
- A category that still holds recipes cannot be deleted, by the action and the foreign key
  both.

**[`docs/design/recipes.md`](docs/design/recipes.md) has the rest.**

### The recipe list chooses many recipes by press and hold

Holding a card (`useLongPress`, `src/components/use-long-press.ts`) starts choosing with
it, and is the only way in — "Choose several" in the three dots was removed by the
household's choice (2026-12-07); then a tap adds or removes one. `RecipeSelectionBar` floats above the tab bar with Delete,
Categories, Add to list, Share and Cancel, and `data-choosing` stands the page's "+" down while
it is there. Filing only ever **adds** headings (`addRecipesToCategories`), so no recipe
can end up under none; deleting asks first (`deleteRecipes`); a list gets each recipe once
through `writeRecipesToList` (`addRecipesIngredients`), pantry and all. Every action
leaves choosing once it has worked. An edit from a card's three dots sends `STAY_FIELD`,
so the save closes over the list instead of redirecting to the recipe.

**A card's three dots also hold the recipe page's own controls**: "Rating" and "Add to
list" (the latter with the multiplier above the lists, starting at 1× on every opening).
Their sheets are drawn once by `RecipeDirectory`, not per card and never inside the menu
(`RecipeRatingSheet`, `RecipeAddToListSheet`; `AddToListMenu` takes `open` for a sheet with
no trigger of its own). The multiplier changes only what the pantry gives up, never the
list's text, so a test of it asks the pantry.

### A recipe lives in one home and can be shown in others

`RecipeShare` is one row per recipe per home it is shared **with**; the recipe itself stays
in `Recipe.homeId`. **Nothing is copied**, which is why an edit is seen everywhere at once
and why the ratings are everybody's together. `src/lib/recipe-sharing.ts` is the one place
that crosses homes for it.

- **What a home *has* is `recipeReach(homeId)`; what it *owns* is `homeDb(homeId).recipe`.**
  Pages, the meal plan, "add to list", the pantry's "what can we cook" and the timers read
  through the first (reads only, a write throws); editing, deleting, preparing the steps and
  resetting ratings stay with the second, or `recipeInScope`. A new reader that uses `homeDb`
  simply never shows a shared recipe. By id across somebody's homes it is `readableRecipe`.
- **`RecipeCategoryLink` holds every home's headings for a recipe**, so anything reading or
  clearing them says whose: `category: { homeId }`. A shared recipe always stands under
  "Shared with us" and may be filed under the home's own headings as well, or none.
- **A share ends only through `endShares`**, from either side: it takes that home's headings,
  planned days and list notes on the recipe along, and never touches a home's own recipe.
  `deleteHome` clears the home's headings on others' recipes first, because
  `RecipeCategoryLink.categoryId` is `NoAction` and those recipes stay.
- **Any member shares, with any home on the installation** (the household's choice), and only
  the home it lives in: a recipe shared with you is not shared on. Nobody is asked at the
  other end; they press Remove. So the share sheet shows every home's name and colour, and
  nothing else about it. Which homes have a recipe is shown only to its own.
- **The home shared with is told** (`tellHomesOfShares`, `src/lib/recipe-share-push.ts`, in
  `after`): one push per home, in its language, to everybody in it but the sharer, and only
  about recipes it did not already have, and at most three times a quarter-hour from one
  person (`takeAttempt("recipe-share", …)`; the sharing itself is never refused). The link carries `?home=` (`HOME_PARAM`), because the home
  open on the phone may be another: the page then offers the switch (`OtherHome`), and
  **never switches by itself**.
- **A card carries a share mark at its top left** where at least one other home has the
  recipe — in its own home only, and not while choosing, when that corner is the tick's.
- **A home with no categories draws no category chips**, "All" and "Shared with us"
  included: only the time filter.
- A shared recipe's picture is served to the homes it is shared with (`/api/photos/<id>`).

### A recipe's rating is every rating ever given, averaged

`RecipeRating` is one row per time somebody rated a recipe, 1 to 5 hearts (`MIN_HEARTS`,
`MAX_HEARTS` in `src/lib/rating.ts`). **Not one per person**: the same person rates the same
dish again after cooking it again, and the score is meant to evolve with them — a press on
the hearts always inserts, never updates.

- **The average is never stored.** `ratingSummary` asks it of the rows every time a page
  draws one; a column beside them would be a second answer to the same question.
- **The range is `rateRecipe`'s to keep** (`readHearts`), not a check constraint, for the
  same reason as `MealPlan`'s columns. A value the buttons cannot produce is ignored.
- It carries no `homeId`, so `homeDb` refuses it and a lint rule rejects `prisma.recipeRating`
  in pages: read it as an include on a homeDb recipe query. `userId` goes null when a person
  leaves, rather than taking the household's opinion of dinner with them.
- The hearts on the recipe page are held while a press is in flight, because every press
  counts and a double tap would otherwise be two ratings. What they show filled is the
  person's own newest rating, not the average.
- The card's meta line is **time · ♥ average**. It used to say "Includes a video"; that went.
- Hearts are the home's `--accent`, never red: red means "about to be deleted".
- **The admins of the home a recipe lives in can reset its ratings** — every row, everybody's — from the
  rating sheet (`resetRecipeRatings`). It is gated by `assertHomeAdmin` on the recipe's own
  home, never `requireAdmin`. The confirmation is asked inside the sheet rather than in a
  second sheet stacked on it: two `Modal`s each push a history entry and listen for
  `popstate`, so one back press closes both.
- **On the recipe page the hearts are in a sheet**, behind a heart icon by the title
  (`SheetButton`, `src/components/sheet-button.tsx`) — it is about
  the whole recipe, not the ingredients. The multiplier and "Add to list" are the same kind
  of icon in the ingredients' heading. As a card, a stepper and a labelled button the
  three crowded out the recipe.

### Ticking something off is the moment the list is for, and it is worth seeing

- `SETTLE_MS` in `src/components/list-items.tsx` and the `tick-off` animation in
  `globals.css` **have to agree**. It is a timer rather than an `animationend` listener
  because the row has to move where the animation never runs — a backgrounded tab, or
  reduced motion. **Untick a settling row and it simply stops settling.**
- The press is handled in `handlePress`, **beside** the optimistic change rather than inside
  it: React runs a form action in a transition, and feedback about a press must not be late.
- **A list's progress is drawn in the home's own `--accent`, not in green.** On a card the
  bar is `edge` — flush along the bottom, full width, no radius of its own — so a card
  carrying one is `relative overflow-hidden`.
- The bar on a list's own page lives **inside `ListItems`**, so the proportion is told by
  the same state the rows are. **It fills from empty on arrival** (`fillIn`, the
  `progress-fill` keyframe, `from` only so it ends at the drawn width); the cards and the
  dashboard do not, because a screen of bars all filling at once on every visit is noise. Everywhere it appears it is `aria-hidden`, because the same
  number is already in words beside it, and `data-progress` carries what it claims.
- **Clearing the last item is celebrated once**, counted before the change is applied — so a
  list emptied by deleting its rows is **not** celebrated. Crossing halfway swells the bar
  and says nothing in words.
- **A ticked row says who got it** (`PersonMark`), drawn only where the home has more than
  one member.
- **Every tick comes off at once from "Completed"'s heading** (`UntickAllButton`, through
  `Collapsible`'s `aside`) — a packing list wanted again for the next trip. Asked first in a
  drawer whose confirm is the home's colour, not red: nothing is deleted. It is the same
  change a single untick makes (`setItemsUndone` beside `setItemDone`): rows keep their
  place, the name under them goes, and the press names the rows it saw, so one ticked on
  another phone meanwhile is left alone. Queued as one `tick` op per row, so it works in
  the car park; the queue is sent in batches of `MAX_OPS`, because one request past it is
  refused whole on every flush. Still no clear-completed: ticked rows are vocabulary.
- **A task is marked done at `TaskDoneButton` and nowhere else**, which is the one component
  behind both places. **Reopening keeps a plain form**: an undo is not an achievement.

**[`docs/design/lists.md`](docs/design/lists.md) has the reasoning, at length.**

### The household's week, and the weeks behind it

- `ClearedWeek` is one row per home per week in which a list was cleared, written by the
  tick that empties one. **A list emptied by deleting its rows writes nothing.**
- `week` is that week's Monday in the home's own zone as `"yyyy-MM-dd"`, **never an ISO week
  number** — `2027-W01` follows `2026-W52` and is arithmetic that goes wrong once a year.
  `@@id([homeId, week])` bounds the table.
- `homeStreak` walks back while there is no gap, and **a run counts as alive when it reaches
  this week or the last one.** `streakLine` is a unit test of its own.
- **The dashboard's ring is today's work, not the week's** (since 2026-12, by the
  household's choice): `dayWorkload` in `src/lib/day-work.ts` counts what the "Today" card
  lists — due by midnight, overdue included — against what was done today and is not due
  again before it ends. **Every task falls on exactly one side of it**: a recurring task is
  never finished, so "done today" and "still owed" are not opposites — **being owed wins**.
  It takes the clock as an argument so a test can say midday and mean midday.
- **A full day is celebrated once per day per phone** (`DayCelebration`): the ring fills
  solid with 🎉 and sends out two rings of light, the lists' `Celebration` plays `big`
  (twice the confetti, in waves, with 🎉⭐✨ falling among it), an "All done today!"
  medal pops up mid-screen, a buzz and one snack. It is **portalled to `<body>`** — the
  ring hops with `scale` and a transformed ancestor traps a fixed child in its box —
  remembered in `localStorage` per home, so the press that finished the day gets it and so
  does the first visit after somebody else finished it, and the tenth visit does not.
- **Ticking anything refreshes three views, not one** (`refreshListViews`).
- **Nobody's name is on the day's ring or the streak**: a weekly score with names on it turns the
  washing-up into a thing worth being seen to do. **The one place names meet counts is
  Settings' Done tab**, by the household's own request, and it is there — for the home's
  admins, one tap off the beaten path — precisely so the dashboard never grows one.

**[`docs/design/week-and-dashboard.md`](docs/design/week-and-dashboard.md) covers this and
the dashboard's layout.**

### The dashboard is a page about what needs attention, and the first screen is all of it

Almost nobody scrolls a dashboard, so every block is spending the only screen there is.

- **The order of the blocks is what each one asks of you**: the date and greeting with the
  day's ring beside them, the person's three tiles, then **Today** — the dinner, what is due for you, and what
  is due for somebody else (folded, count on the heading) as rows of one card — then the
  days ahead's dinners.
- **The three tiles are each person's own** (`User.dashboardTiles`, `readTiles` in
  `src/lib/dashboard-tiles.ts`): start sleep, start breastfeed (V/H), create recipe, a
  random recipe, "what can we cook", the meal plan's next seven days, a new task, the
  knitting counter, or one of the home's lists (`list:<id>`). A new kind is a key in
  `TILE_KINDS` and `TILE_MODULE`, its name and glyph in `dashboard-tiles.tsx`, and a tone in
  `globals.css`. The random one goes to `/recipes/random`, which redirects to a recipe with
  `?random`, where "Find another" replaces it; its links are `prefetch={false}`, because
  every request is a draw. Every tile is the same `Frame`: glyph on the
  home's tint and a label on top, the number, then the action pinned to the bottom. **Nothing is chosen for anybody**: a place never
  filled, or holding a list this home does not have, is empty, and an empty place is the
  one that says how to fill it ("press and hold"). Holding any tile opens the chooser;
  `/profile` has the same choice. The sleep and feed tiles are the baby page's own
  actions (`toggleSleep`, `pressBreastSide`), so a tile and `/baby` cannot disagree.
  The old numbers (due for you, to buy, run out) were removed by the household's choice.
- **Tonight's dinner is a row, not a hero.** The appetising photograph is one tap away.
  The page asks `tonightsDinner` itself and hands it to `DinnerRow`, because it has to
  know whether "Today" has anything in it before drawing the card.
- **Only tasks due today or overdue are drawn** (`nextDueAt` up to `endOfDayInZone`, the
  reminder job's bound) — what is due later in the week is `/tasks`' to show.
- **A due task is one row**, the date as coloured text rather than a badge — a card per
  task was ~100px each and three of them pushed everything else off the screen.
- **The days ahead are drawn only when one of them is planned**, and start tomorrow:
  tonight is already the dinner row.
- **There is no block of lists**, and no favourites (both removed 2026-12, by the
  household's choice): a list is on the dashboard as one of the person's tiles.
- **A list tile has "+ Tilføj"**, a drawer that adds to the list without leaving the
  dashboard (`addListItem`, then `router.refresh()`), so all three tiles end in a row of
  buttons and line up.
- **The home's picture is a square beside the greeting, not a photo banner** — a photo's
  height is what the numbers and the days ahead needed. Drawn only when there is one.
- **The opening — date, greeting, ring, the three tiles — hangs from the header as one
  band** (`HomeBanner`, `.home-banner`), full width in the header's linen, rolling down on
  arrival and back up when a tab leads away (`useLeaveHome` holds the navigation for
  `banner-up`). It is the same content in the same height, so it costs the first screen
  nothing; the header drops its line while it hangs there.
- `e2e/suggested-recipe.spec.ts` holds the result: the dinner row under 160px, and the
  week, the dinner and what is due all on one 390×680 screen.

**[`docs/design/week-and-dashboard.md`](docs/design/week-and-dashboard.md) says why each.**

### A list works in a shop, where there is no signal

Two deliberately independent halves: **the page comes back from the service worker**, and
**the ticks come back from IndexedDB**.

- **Every queued change says what the row should end up as, never what to do to it** — a
  tick carries `done: true`, not "flip" — and an **add carries a row id chosen in the
  browser**. That is the whole reason a queue can be sent twice.
- **Only ticks, adds and amounts are queued.** A delete and a drag stay online-only: both
  are kitchen-table edits, and both would need a rule for two phones disagreeing.
- **The writes live in `src/lib/list-writes.ts`**, shared by the actions and the queue's
  endpoint, so neither decides separately what a tick means. `setItemDone` counts a week
  **only when the tick actually changed the row**.
- **The endpoint is a route, not a server action**, because the browser may have been away
  across a deploy. It answers per op, and `applyQueuedOps` **rejects rather than throws** —
  one bad op must never take the other nineteen with it.
- **A browser that says it is online is not evidence**, and a flush that carried nothing
  proves nothing, so it never claims the connection is back.
- `public/sw.js` has two jobs. Pages are **network-first** and only `/dashboard` and the
  lists are kept; assets are cache-first **except** where the request asked for no cache.
  **It never touches anything but GET** — except the share menu's one POST (next section).
  It is registered from the app layout, on every page.
- **Logging out takes this browser's copy of the household with it**: the kept pages, the
  queue, and the household's pictures in the asset cache — and its push subscription,
  which `LogoutButton` removes *before* the session ends, since afterwards nothing can say
  whose it was.

`e2e/offline-lists.spec.ts` drives a genuinely offline browser, and
`e2e/logout-forgets.spec.ts` asks what is left in Cache Storage afterwards.
**[`docs/design/offline.md`](docs/design/offline.md) has the reasoning.**

### An open list follows what the rest of the household does to it

Two people shop from one list at once, so a tick on one phone has to reach the other.
**A write pushes a nudge; the phone still asks.** Serverless functions cannot hold a
socket open, so Supabase Realtime holds it: every list write announces itself with one
HTTP request, and a phone that hears it asks the same question the poll always asked.

- The page hashes what it draws with `listVersion` (`src/lib/list-version.ts`) and hands
  the result to `ListItems`. `useListFollow` asks `/api/lists/<id>/version` and calls
  `router.refresh()` **only when the two differ**, so the rows, the bar and the add box's
  suggestions all come from the one query that draws them.
- **What is hashed is exactly what the page draws.** A field the page shows and the hash
  leaves out is a change the other phone never sees; the route and the page must select
  the same fields, and `tests/unit/list-version.test.ts` names each one.
- **What is asked is the same; only *when* differs.** A nudge on the home's channel asks
  at once; the timer asks every `FOLLOW_MS` (3s) with no channel, and every
  `LIVE_FOLLOW_MS` (30s) while one is joined, because Broadcast is at most once and a
  nudge sent while the socket was reconnecting is never heard. Joining — and rejoining —
  asks once to catch up.
- **The nudge is a list id and nothing else** (`src/lib/realtime.ts`). No rows travel
  through Supabase, and a nudge lost, doubled or spoofed costs one question the poll
  would have asked anyway.
- **Every write that changes what a list's page draws calls `announceListsChanged`** —
  in the list actions it is `listChanged`, beside the `revalidatePath` of that page; the
  pantry's add and the offline queue call it directly. A new writer that forgets is a
  list that updates at the next 30s poll, which looks like lag rather than a bug. It
  runs in `after`, so the person pressing never waits on Supabase, and it never throws.
- **Channels are private, one per home (`home:<homeId>`).** `/api/realtime/token` signs
  a 15-minute HS256 token with `SUPABASE_JWT_SECRET` whose `homes` claim is every home the
  person belongs to; the `realtime_home_channels` migration's policy on
  `realtime.messages` lets a phone read a topic only if it names one of them. **There is
  no insert policy** — phones never broadcast, only the server with the secret key.
  `tests/unit/realtime.test.ts` holds the topic's prefix and the policy together.
- **All four `SUPABASE_*` settings or none.** Without them nothing is announced, the
  token route answers `{ enabled: false }`, the socket library is never loaded, and a list
  polls every 3s — which is what the test suites and a laptop run. **Some of them, or a
  `SUPABASE_URL` that `new URL()` will not parse, is off too but not silent**
  (`realtimeSetup`): production ran six weeks on `SUPABASE_URL=https://…` (the name pasted
  into the value) with every broadcast failing in the log alone. A broken setup makes
  `/api/health` degraded, and it and the latest failed broadcast (`ServiceFailure`,
  `src/lib/service-failures.ts`) are on Admin → System and in the health detail. **No suite talks to a
  real Realtime**, so a change to the request's shape, the token's claims or the policy is
  confirmed only on two phones against production.
- Nothing is asked of a hidden tab or an offline browser — the queue owns that stretch.
  A fingerprint already refreshed for is never refreshed for twice, so a page and route
  that ever disagreed cannot redraw the list every three seconds for ever.
- **`@supabase/realtime-js` alone does two things `supabase-js` did for it**, and both
  fail silently: it wants a `wss://` address (it will not derive one from `https://`),
  and a join sent before the `accessToken` callback has resolved carries no token, which a
  private channel refuses. `followListSignal` awaits `setAuth()` before subscribing.
- `e2e/list-follow.spec.ts` drives two browser contexts against one list (polling).

**[`docs/design/lists.md`](docs/design/lists.md) has the reasoning.**

### A shopping list can be drawn in the order the shop is walked

`List.grouping` is a setting per list (`GroupingField`, beside `AmountsField` in the
create and edit sheets): `NONE` (dragged by hand), `AISLE` or `OWN` (next section). **One
enum, never a flag per way** — it was `groupByAisle`, and a second boolean beside it would
have been two answers to "how is this list drawn". `AISLE` is for a shopping list, taken
round a shop: the open items are drawn under `ShopAisle` headings in one fixed order,
produce first and the freezer late; ticked items fold into "Completed" as ever.

- **Where an item goes is answered three ways, in this order:** what the household said
  (`AisleChoice`, one row per home per `pantryKey`), the built-in list (`lookupAisle` in
  `src/lib/shop-goods.ts`, which also reads the pantry's goods across from their shelf),
  and otherwise nowhere yet — "Not sorted yet", drawn first. `aisleOf` is that sentence,
  and it runs in the browser, so a row typed a moment ago lands in its aisle at once.
- **Per home, not per list.** Cream is in the same aisle on every list and every week, so
  a move by hand (`moveListItemAisle`, the ⇅ where the drag handle would be) is made once.
- **The model is asked only about what nobody could place**, by `sortListAisles`, sent in
  the background by an open grouped list that notices such a row. `sortShopAisles`
  (`src/lib/aisle-sort.ts`) is the fourth model reader, bounded like the pantry's —
  `overMonthlyLimit` inside it, `takeAttempt("aisle-sort", …)` (40, because it fires on
  its own), `tests/unit/ai-readers.test.ts` holding the request's shape. Its answers are
  written with `skipDuplicates`, so it never overrules a move made while it was thinking.
- **A grouped list is not dragged.** The shop decides the order; moving a row between
  aisles is the one kind of "put it somewhere else" it has.
- **The remembered aisles are hashed into `listVersion`**, and asked for by the page and
  the version route through the one function (`rememberedAisles`), so a move on one phone
  moves the row on the other.

### A list can keep categories of its own

`grouping: "OWN"` draws the open items under `ListCategory` headings that **one list keeps
for itself and no other** — the cabin's "Hardware store" is not the party's. Kept in the
sheet behind the round button beside the list's title (`ListCategoriesButton`,
`src/components/list-categories.tsx`): add, rename, ↑/↓ for the walk order, delete.

- **Which heading an item is under is `ListItem.categoryId`, on the row** — not remembered
  per key like an aisle, because the headings are the list's own; a ticked row brought
  back keeps its heading, which is all the remembering one list needs. Null is "No
  category", drawn first.
- **Deleting a heading leaves its items on the list, unsorted** (`SetNull`), and the
  in-sheet confirmation says how many. Deleting the list takes its headings (`Cascade`).
- `ListCategory` carries no `homeId`: `homeDb` refuses it, the lint rule rejects
  `prisma.listCategory` in pages, and every action reaches it through its list's home.
  A heading id from another list is simply not found — the row is filed under none.
- **The add box offers the headings as chips** and keeps the chosen one for the next item.
  A queued add carries `categoryId` (optional in `opsSchema`, so an older queue still
  parses). Adding it under none keeps the heading it had.
- **Under a chosen heading, an item is its text *and* that heading** (`findSameItem` in
  `src/lib/list-writes.ts`): "Legetøj" under "Bagsæde" and under "Bella" are two rows, and
  only a row under the same heading clashes or comes back. A ticked row filed nowhere is
  adopted and moved there; a ticked row under *another* heading is that heading's and is
  left alone — so the add box's suggestions under a chosen heading leave those out too.
  Asked under no heading, the whole list is searched, as before.
- **The sheet lives once, beside the title.** The list's own "Set up categories" offer
  (while it has none) opens it by an event (`SetUpCategoriesButton`) rather than drawing a
  second sheet: that offer unmounts the moment the first heading exists, and took its
  sheet with it under the thumb that added the heading.
- The headings and each row's `categoryId` are hashed into `listVersion`, so a rename or a
  move on one phone redraws the other.

### An item can say which recipe put it there

`ListItemSource` pairs a list item with a recipe, and "Add to list" on a recipe writes them.

- A line already on the list is **wanted once more**, so the amount goes up by one; a line
  **ticked off earlier comes back at one**; and the pairing is **one row per (item, recipe)**.
- **The note goes when the item is ticked off**, in `toggleListItem`: it answers "why is this
  on my list", which is a question about the shop still to do. Putting the item back brings
  back the item and not the note.
- It carries no `homeId`, so `homeDb` refuses it and pages read it as an include. Both ids an
  action is given are checked against the caller's homes, because one press sends both.

**[`docs/design/lists.md`](docs/design/lists.md) has the reasoning.**

### The household has a cupboard, and the shopping list is told about it

Almost every recipe opens with salt, pepper, oil and butter, and almost no household
needs to buy any of them. Before `PantryItem` existed, "add the lasagne" put those four
lines on the shop every time and the three that mattered were somewhere in among them —
so the note under each item saying which recipe asked for it was answering a question
nobody had, about salt.

**A pantry entry is a name, a quantity, a way of keeping it and a shelf.** `measure`
(`PantryMeasure`) is `PIECES` or `ENDLESS`, and there are no units. **A stk is one use** —
enough for cooking something once, however the household divides a packet (a kilo of rice
used 200 g at a time is 5 stk) — and **endless is had or not** (salt, oil, the spice rack),
held to 1 or 0 by `heldAs` and drawn as a switch ("Har"/"Løbet tør") rather than a
stepper. Grams, kilos and tins were tried first and dropped: keeping weights current was
more work than any household did, which is the whole reason for this shape. Zero is "run
out" for both, so matching against the shopping list still asks only the one question it
always has, in or out — `measure` is never read by `stripStocked` or `matchedStockedKey`.
Running out is therefore **bringing the quantity down to zero** rather than deleting the
entry, and the next recipe that wants rice puts rice back on the list — which is the second
half of what the feature is for. Deleting is the different sentence: this household has
stopped treating it as something it always has in.

**A recipe put on a list uses what the cupboard answered for** — `planPantry` in
`src/lib/pantry.ts`, called by `writeRecipesToList` and written in the same transaction as
the list. Every line the pantry covered takes one stk of each counted entry that covered it,
per time the recipe is being made (`pantryUses(times)`, so ½× is still one); an endless
entry is never counted down, and only a person marks it run out. **A line bought rather than
taken takes nothing** — bought and used leaves the cupboard where it was — so ticking a list
item never touches the pantry, and neither does "still add it" in the ambiguous-line dialog.
**Short is shopping**: a counted entry with fewer stk left than a line uses gives up what it
has and the line goes on the list after all; stock is spent recipe by recipe, so the second
of two recipes wanting the last stk is the one that shops. A press the pantry answered in
full still counts down, even though it adds nothing. The count happens at the press, not at
the cooking: a dinner dropped afterwards is put back by hand.

**What matches is `key`, not `name`.** `pantryKey` in `src/lib/pantry.ts` is
`shoppingText` again, lower-cased — the same normalisation that decides two recipes'
lines land on one row of the shop. Matching on anything else would be a second opinion
about what two lines have in common, and the one that quietly disagreed would be this
one: an entry reading "Salt" on the page and silently failing against "2 tsk salt",
which looks like bad luck rather than a bug. The key is derived and never typed —
written in that one function, rewritten on **every** save, so a rename moves what the
entry answers for. `@@unique([homeId, key])` is on the key for the same reason the
matching is: the invariant worth holding is one entry per row of shopping, and "Salt"
and "salt" are not two basic goods. A name that normalises to nothing at all ("`,`") is
refused rather than stored — it would match no ingredient line ever written, and then
claim the next such entry was a duplicate of it.

**Only an exact key is answered for without asking; a key matched by a run of its own
words is asked about instead.** `matchedStockedKey` in `src/lib/pantry.ts` tries the key
as written first, then the longest contiguous run of its own words that the pantry has
an entry for, from any position — a qualifier sits in front of the ingredient it
describes ("tørret spidskommen" is *matched* by a pantry that has "spidskommen", "røget
paprika" by one that has "paprika") as often as it trails it ("hakkede tomater på dåse"
is matched by one that has "hakkede tomater" — "på dåse" names the tin, not the tomato).
But a qualifier the household never typed into the pantry is not assumed to mean the
same shelf, so `matchLine` keeps the two apart — `fullyExact` is true only where every
part of the line matched *as written* — and `stripStocked` silently drops a line off the
shop only on `fullyExact`. Anything matched only by dropping a qualifier is routed
through `ambiguousLines` exactly like a combined line the pantry only partly answers
for, and the household is asked. Only whole words move, and only as a contiguous run,
never a substring reaching inside one — Danish compounds carry no space of their own
("hvidløg", "rødløg") — a pantry entry for "løg" stays an exact match for "løg" and is
never mistaken for garlic, and never even reaches the question. A line naming more than
one thing ("Salt og
friskkværnet peber") is split on "og"/"and"/"&" first, and each half is checked the same
way — so a cupboard with salt and pepper, spelled however the recipe qualified the
pepper, still asks rather than silently deciding the pepper qualifies too.

**The cupboard is taken out in one place**, `writeRecipesToList` in
`src/app/actions/lists.ts`, so a recipe added from its own page and a whole week added
from the meal plan cannot come to disagree about it. It is read at the press rather than
when the page was drawn, because the pantry is a thing somebody may have just corrected
on the way to the shop, and the split is made **before** anything is read or written: a
press the pantry answers for in full leaves without opening a transaction, and the two
things the caller has to say — what went on, what was left out — are decided together.

**What was left out is said.** A line that quietly never arrives reads as one the app
forgot, and a household that cannot tell "we already have salt" from "the salt went
missing" stops trusting the button either way. `ActionResult` carries an optional `note`
for exactly this, and `pantryNote` names what was covered up to three of them and counts
the rest — "Salt, Peber and Olie" is something a cook can disagree with, and "3 skipped"
is something they can only take on trust. A recipe the pantry answers for **in full** is
a refusal rather than a cheerful "Added to Shopping", because nothing was added.

**It answers what a recipe assumed, never what a person asked for.** Typing "salt" into
the add box puts salt on the list, pantry or no pantry: that is somebody asking on
purpose, and second-guessing it would be an app arguing with its own add button.

**`/pantry` is reached from the side menu, above Settings, and it is
everybody's.** The actions take the home from the session and go through `homeDb`, and
they make **no admin check at all** — unlike the recipe-category ones beside them.
Which household ran out of rice on a Tuesday is not a question about who runs the
household, and a pantry only an admin could correct would be out of date by Thursday.
Within a shelf the page is ordered by name and never by what has run out: both questions
asked of it ("is the rice in", "we've run out of rice") begin by finding rice, and a list
that reordered itself under the household's thumb on every tick would answer neither.

**The state is a quantity, not a tick, and the name is edited by pressing it.** A
checkbox says "this one is selected" — something picked out of a list on the way to
doing something with it, which is exactly what a shopping list's boxes mean and exactly
what this is not: a pantry entry is a standing fact about the cupboard, a number until
somebody changes it. `PantryQuantityField` (`src/components/pantry-quantity-field.tsx`)
is a stepper with a floor of zero rather than one — zero is the pantry's own "run out",
not out-of-range input to correct away from. It is optimistic and is told the quantity
to land in rather than "one more/one less", so the same press arriving twice — a double
tap, a retry — leaves the cupboard saying what the thumb meant rather than applied again
on top of itself; and `setPantryQuantity` writes **the quantity and nothing else**. The
name beside it opens an editor in place, the same way a list item's does — a name is the
one thing on a row worth changing without a trip to a sheet. A refused rename (the
household already keeps something under that name) needs no undoing: the optimistic name
falls back to the stored one when the transition ends, and the row says why underneath
itself.

**How it is kept and the shelf are in the sheet behind the three dots, not on the row.**
Both are set once and then left alone, and a control on every row is room taken from the
name on every row. "Edit" in the `ItemMenu` opens one `editPantryItem` sheet of chips for
both, with the expiry date and the entry's picture under them; turning a counted entry
endless keeps "have it" if it had any. **The picture is drawn in that sheet and nowhere
else** — a thumbnail on every row is room taken from the name. **The name leads the row,
on the left**, as a list item's does — finding rice is the first thing every visit does —
then the stepper (reading "3 stk") or the switch, the same width so the column lines up,
then the three dots at the far end. Delete stays last in that menu, a gap away from the
stepper so a thumb aiming at "we're out of rice" does not land on it.

**A quantity is whole uses, and an entry may carry an expiry date.** `quantity` is an
integer up to `MAX_PANTRY_QUANTITY` (999), read by `clampPantryQuantity`, which rounds a
part-use up (half a packet left is still a dinner's worth to plan around). `expiresOn` is
optional, a day as `"yyyy-MM-dd"` like `MealPlan.date`, set in the same sheet and cleared
by emptying it. The row draws an amber warning icon (the app's "overdue", never the home's
colour and never red) from `EXPIRY_WARNING_DAYS` (14) before it — **the days are counted by
the page on the household's clock (`expiryWarning`), and whether any is left by the row from
its optimistic quantity (`warnsOfExpiry`)**, so an entry stepped down to zero stops warning
under the thumb: an empty packet past its date is on the shopping list already.

**The page is grouped by shelf.** `PantryCategory` is a fixed set (spices, oil & vinegar,
sauces, baking, pasta/rice/grains, tins & jars, fridge, freezer, drinks, baby, bathroom, cleaning, other), named in
`PANTRY_CATEGORY_LABELS` and drawn in that order, empty shelves not drawn. **Null is "not
sorted yet" and is not `OTHER`**: `OTHER` is somebody having decided it goes nowhere in
particular, null is nobody having decided, and they answer different questions. Unsorted
entries come first, under a heading carrying the button that sorts them. The built-ins
stay a fixed set, because every kitchen has them and a fixed set is the only kind of
answer a model, `lookupGood` and the shop's aisles can be held to.

**A household can add shelves of its own beside them** (`PantryShelf` — "Snacks", "The
garage"), kept by its admins on `/settings` next to the recipe categories
(`src/app/actions/pantry-shelves.ts`, gated like those). **An entry is on one shelf, held
in one of two columns** — `category` for a built-in, `shelfId` for an own one, never both,
the way `MealPlan.recipeId`/`leftoverOf` are — so `readShelfChoice` writes both on every
save, and everything past the database reads them as one `ShelfId` through `shelfOf`
(a built-in's name or the own shelf's cuid; they cannot collide). The page and the sheets
are handed the named, ordered list from `shelvesOf` (built-ins, own by name, then
Other). **Only a person files onto an own shelf**: `sortPantry` asks only about entries
with both columns null, and files onto built-ins. A name a built-in already has, in
either language, is refused. **Deleting one unsorts what was on it** (`SetNull`) rather
than refusing like a recipe category — "not sorted yet" is a state the pantry already
has; the confirmation says how many are moving.

**Recipe categories and own shelves are kept with one frame** (`CategorySection` and
`CategoryRow`, `src/components/category-admin.tsx`): the list of what exists with what is
in each, a green "+" in the heading and a sheet to add, the three dots to edit or delete.
`ItemMenu`'s `deleteAction` is optional for exactly this — a category holding recipes
offers Edit and no Delete.

**Where a new entry goes is answered by a list first and a model second, and nothing
waits on the model.** `src/lib/pantry-goods.ts` is a list of common basics — each its two
languages on one line, plus the spellings a household types — with the shelf and usual
way of keeping each (rice, tins and onions counted; spices, oils and the fridge endless). `lookupGood` (exact key, then the longest run of whole words, like
`matchedStockedKey`, so "røget paprika" is paprika and "rødløg" is never "løg") is the one
answer: the add sheet previews the shelf with it and `createPantryItem` saves with it, so
the two cannot disagree. A known good starts on its shelf, kept its usual way; that way
is **only ever** the list's or the person's, never the model's. A name the list does not know is stored at once, unsorted, and the add sheet sends
`sortPantry` afterwards without waiting — so the row appears under "Not sorted yet" and
moves onto its shelf when the answer lands, and there is no `AiOverlay` for an add because
nobody is waiting. `sortPantry` runs the list over every unsorted entry first (free), asks
`sortPantryGoods` (`src/lib/pantry-sort.ts`, the third model reader) about only what is
left, in one call, and writes with `category: null` in the `where` so a shelf somebody
chose by hand meanwhile is never overruled. It is bounded like the other two readers —
`overMonthlyLimit` inside the reader, `takeAttempt("pantry-sort", …)` per person spent
only when the model is actually asked, `tests/unit/ai-readers.test.ts` holding the
request's shape — and the heading's button draws `AiOverlay` only when the page knows the
model will be asked (something unsorted that `lookupGood` does not know).

**Adding is the green "+" and a sheet, like every other page, and the sheet says "you
already have that" before it adds anything.** `PantryAddDialog` is the `create`
`IconButton` beside the page's title and a `DialogForm` — written out rather than through
`FormDialog` because its fields read the name as it is typed and a successful add may
send `sortPantry` afterwards. The shelf is asked with the same chips as the edit sheet,
starting on "choose for me", which names the shelf `lookupGood` would pick. **It also asks
stk or endless**, starting on stk except where `lookupGood` knows better ("salt" moves the
chip to endless until somebody picks by hand), and how many uses only for stk.
`createPantryItem` stores what the sheet sent; only a form sending no `measure` at all
falls back to the list's.
As a name is typed the sheet offers the entries already kept that it could be, under
their own heading, and then common basics not yet kept, in the household's own language.
Picking a kept one adds nothing: it closes the sheet and shows the row, washed in
`--accent` (`animate-pantry-found`), because somebody typing "ris" almost always meant
"is the rice in". A name whose key is exactly one already kept says so before the press.
The suggestions sit in the sheet's own flow, not floating over it: `ModalBody` scrolls,
and would clip a list drawn outside it.

**Every shelf starts folded, and a folded shelf still says what is on it** — its count,
how much of it has run out, and its names on one line — so the whole cupboard reads on one
screen instead of eight. A shelf opens by itself wherever the answer is its rows: a search
or "Only run out" opens every shelf holding a match, and an entry that arrives or moves
opens the shelf it landed on (which is why `PantryShelves` stays mounted, empty state and
all, from the very first entry). A shut shelf's rows are `hidden` for the reason below —
which is also why the fold is drawn by hand rather than with `Collapsible`, which unmounts.

**The shelves can be narrowed, and a narrowed row is hidden, never unmounted.**
`PantryShelves` draws them under a search box (name, key, *and* the shelf's own name, so
"krydder" is the spice shelf) and an "Only run out" switch; both start empty on every
visit, because a pantry that opened already filtered would look half empty. A row the
filter leaves out stays in the tree under `hidden`, because it may be holding an
optimistic quantity or name on its way to the server, and unmounting it would drop that.
The add sheet's "show it" is an event (`showPantryRow`) rather than a scroll of its own,
since only `PantryShelves` knows to clear the filter that may be hiding the row first.

**Everything at zero goes onto a list in one press.** The pantry already knows what is
missing, so asking somebody to type those five lines into the shopping list is asking
them to say it twice: `addPantryToList` is the same `AddToListMenu` the recipe page and
the meal plan use, pointed at the rows sitting at zero. **Nothing is bumped back up** —
what has run out has run out until somebody has been to the shop, and a list is a plan
rather than a receipt; touching the quantity here would have the pantry telling the next
recipe that the rice is in because somebody wrote rice down. Each line goes through
`addItem`, so "already there" means what it means everywhere else: a ticked row comes
back at one, an open row is left alone (being out of rice is not a reason to buy two),
and what was left alone is named in the note. Row by row rather than in one transaction,
unlike a recipe's ingredients: every line is independent and the run is idempotent, so a
press that failed halfway is finished by pressing again — which beats one that undoes
the rows it managed. **It is the cart icon beside the run-out count, and only while
"Only run out" is on** — the same `SheetButton` the recipe's ingredients carry, drawn at
the moment the page shows exactly what the press would add, rather than a labelled button
beside the title taking room on every visit. Under the filter it is drawn whatever the
count says, because the quantities are optimistic and a control that came and went with
the count would arrive a beat after the thumb that caused it.

**"What can we cook?" asks the cupboard the other way round.** The pot icon beside the
pantry's count opens `PantryCook`: the five recipes whose lines the kitchen covers the
largest share of (`rankByPantry` in `src/lib/pantry-cook.ts`, ranked like `rankByOverlap`
and for the same reason), with a box for what is in the kitchen but not in the pantry —
the chicken bought yesterday. **What is typed there is never stored**: it is today's
fridge, not the cupboard. The recipes are fetched when the sheet opens
(`pantryCookCandidates`) and ranked in the browser, so an extra re-ranks at once. Derived
staples are left out of both sides, and a line counts as had by `lineInStock`, which is
looser than `stripStocked` on purpose — a wrong answer here only moves a suggestion up.

**A stocked entry also counts as a staple for the meal suggestions.** `staplesOf`
exists so a household need not keep a list of its own cupboard for the ranking to be
worth reading — but a home that keeps one anyway has said something better than any
inference from its recipes, and an ingredient nobody is buying either way cannot be what
two dinners have in common. `weekSuggestions` on `/meals` unions the two.

### The baby log is one table of events, and a timer is a row with no end

`/baby` is a log of sleep, feeds and nappies for the home's baby (`Baby`, one per home on
the page; a table so a second child is rows). Everybody's, like the pantry: the actions in
`src/app/actions/baby.ts` take the home from the session and make no admin check.

- **Every entry is a `BabyEvent`**: `kind` (`SLEEP`, `FEED`, `DIAPER`), `startedAt`,
  `endedAt`, `details` (JSON) and a note. A new kind is an enum value and a schema in
  `src/lib/baby.ts` — never a table. **`details` is read only through
  `readBabyDetails`**, which makes anything stored well-formed rather than throwing.
- **A running timer is `endedAt: null`** on a sleep or a breast feed, and its time is
  always worked out from stored instants against the clock — never counted on a phone —
  so it runs on with the app closed and reads the same on both parents' phones. A breast
  feed's sides are banked by `switchBreastSide` on every press, and `lastSide` is stored
  because two totals cannot say which side came last.
- **A timer's press says what it means** (`to`: `run`/`pause` on a side, `asleep`/`awake`
  for sleep), and a press the stored row already answers changes nothing — a phone that
  has not yet heard of the other's start must not pause what it meant to start. The
  dashboard's feed tile finishes a feed itself (`finishBreastFeed`): V/H starts one, and
  while it runs the two buttons are pause and stop (icons); paused, they are the sides
  again, and the feed is ended on `/baby` (the clock links there). **The tile's clock is time fed** — both
  sides' banked seconds plus the side running now — so a pause stops it. **The sleep tile
  is its twin**: running, pause and stop; paused, carry on and stop (`pressSleepPause`).
  **A paused sleep is still running** (`endedAt: null`) with `details.pausedAt` set;
  `sleptMs` stops at the pause, carrying on banks it into `awake`, and ending a paused
  sleep (`toggleSleep`) ends it *at the pause*, when the baby woke. **Idle, both tiles
  say how long since** — sleep "awake for" from `sleepState`, feed "ago · last V/H" from
  `lastFeed`/`lastBreastSide` over breast feeds only — looking back three days
  (`BABY_LOOKBACK_MS` on the dashboard) and otherwise just offering to start. The baby actions
  revalidate `/dashboard` as well as `/baby`, whose tiles follow like the page does.
- **A timer stopped is carried on, not restarted, for `RESUME_WITHIN_MS` (30 min)** —
  `resumableFeed` / `resumableSleep`, offered beside "new", never instead of it — on
  `/baby` and on the dashboard's tiles alike (▶ beside "New" for a sleep, ▶ before V/H
  for a feed; the page hands each tile its `resumable`, and the tile drops the offer
  itself once the window has passed on its own clock). A breast
  feed comes back paused with its sides kept (`resumeFeed`); a sleep comes back with the
  gap banked into `details.awake` (`resumeSleep`), and **a sleep's length is always
  `sleptMs` — its span less `awake`** (the timeline, the tiles and the charts' hours).
  Where in the span the waking fell is not kept, so the strip still draws one block.
- **Nap or night is decided, not stored**: `isNightSleep` from when the sleep *started*
  (`NIGHT_FROM_HOUR`–`NIGHT_UNTIL_HOUR`, 18:30–07:00 on the household's clock), and
  `details.night` holds only an override. **A nap still asleep at 18:30 turns into the
  night there** (`nightBeginsAt`, by the household's choice, 2026-12-14): 18:15–23:00 is a
  quarter hour of nap and the rest night, in the strip, the charts' hours and the bedtime
  trend (`splitAtNight`). Only the evening splits — a night running past seven stays
  night — and an override is the whole sleep's. One word for the whole sleep (the
  timeline's title) is `isMostlyNight`. One sleep runs at a time.
- **Days are the household's days**: `clipToDay` cuts an entry to one day as hours from
  that midnight, so a night from 22:00 to 06:00 is drawn on both. Times arrive as
  `datetime-local` values read by `instantFromLocal`; a field left on the current minute
  means now, to the second, so two things logged in one minute keep their order.
- **A kind switched off is hidden, never deleted** (`Baby.track*`).
- **The top of the page is one row of tiles, each with its own "+"** — sleep, breast,
  bottle, solid food, nappies (`BABY_TILES`, `src/lib/baby-tiles.ts`); there is no dock of
  buttons at the bottom. The row scrolls sideways; a tile **held** (300 ms, dnd-kit's
  `delay`) lifts and is dragged, so a swipe still scrolls. The order is **the person's**
  (`User.babyTiles`, read through `readBabyTiles`), like `navPins`; which tiles are drawn
  is the home's (`track*`). A tap on a tile still narrows the list (`?show=` takes a tile,
  or `feed` for every feed — the dashboard links to that).
- **The three kinds have colours of their own** (`--baby-*` in `globals.css`, named in
  `src/lib/baby-colors.ts`, held by `tests/unit/baby-colors.test.ts`): not the home's
  accent and none of green, red or amber.
- **The page and the dashboard's baby tiles follow the other phone through `useFollow`.**
  Every baby action calls `announceBabyChanged` (a `baby-changed` nudge on the home's
  channel, carrying nothing), and hearing it is a `router.refresh()`. Underneath it asks
  every 10 s, or every 30 s while the channel is joined. **A page arriving with `drawnAt`
  more than 5 s old is a copy out of the router's cache** (the tab bar prefetches) and is
  asked for again at once — that was a sleep stopped on the dashboard still shown running
  on `/baby`.
- **The log and the charts are one page, drawn side by side** (`SwipePager`,
  `src/components/swipe-pager.tsx`): `/baby` renders both, and which is on screen is
  `?tab=charts` (`src/lib/pager.ts`). So the other tab is already there and follows the
  finger the moment a swipe starts — two addresses could only show it once the swipe had
  ended and the server answered, and prefetching (tried first) did not change that.
  Turning is `history.replaceState(null, …)` — **`null`, not `history.state`**: Next
  lets a replace carrying its own state past without telling `useSearchParams`. Nothing
  is fetched or remounted, and a refresh keeps both panels' state, because a change of
  search params never remounts a page (a change of path or route param would).
  `/baby/charts` redirects there, its `period`/`to` kept.
- **A pager section's segments differ only in `?tab=`** (`{ href: "/baby?tab=charts" }`
  in `SECTIONS`): `SectionTabs` then lets the pager drag the page (its own
  `useSectionSwipe` stands down), follows it through `PAGER_DRAG`, and a press sends
  `PAGER_GO` instead of navigating. `SECTION_PATHS` leaves such a section out, since
  turning is not a page arriving. The page off screen is `inert`, `aria-hidden` (an e2e
  role query wants `includeHidden: true`), at most a screen tall, and lifted to just under
  the header while it slides in. `e2e/baby-tabs.spec.ts` drives a real touch swipe.
- **The "+" is the log's, over both** (`AddSheets` in `baby-log.tsx`: a sleep written
  down afterwards, a feed, a nappy — the only way to log a sleep with times). It is
  portalled, so it stays on screen when the charts are.
- **The charts (`/baby/charts`) are positioned blocks, not a chart library** — the trends (bedtime/waking, awake/nap/night hours, breastfeeds) are one small SVG, `TrendPanel`, where more is always higher, a later bedtime included, and whose number carries an arrow from `trendDirection` (latest median against a window before; slate, never green or red); a trend counts only days that are over (`dayTotalsTrend`), since today's hours so far read as a short day; `chartDay` works out a day's bounds once and skips entries off the day before `clipToDay` — the time-zone conversion per entry per day was 2.6s of a month; a press on a period lights at once and dims the charts (`ChartsPending`) while the server draws, and the log and the charts load side by side (`LogPanel`) — marks on a
  24-hour line and bars of a height. What they draw is `src/lib/baby-charts.ts`
  (`chartDay`, `summarise`): a sleep counts on every day it covers, a feed on the day it
  began, and averages are over days with anything logged. `?period=day|week|month` and
  `?to=` (the last day drawn) are the page's whole state.
- `db:demo` gives the `flat` and `da` homes a fortnight of log, with a nap running if the
  seed runs during one.
- **Milestones are the third tab** (`?tab=milestones`, `MilestonesPanel`): `BabyMilestone`,
  a day (`"yyyy-MM-dd"`) with a title, note, and a face — a picture, a chosen icon from
  `MILESTONE_EMOJI_CHOICES`, or null for "guess from the title" (`milestoneFace`, never a
  stored guess). **Not a `BabyEvent` kind**: an event is an instant with a length the
  charts count; a milestone is a day with a story. The age on each card is `ageOn` from
  `Baby.bornOn` (set in the baby's settings), drawn only where known. The log owns the
  page's "+" (portalled over every tab), so on this tab it opens the panel's sheet by
  event (`MILESTONE_ADD`). Suggested firsts carry no "typical age" on purpose.
  **A milestone can be a big one** (`BabyMilestone.big`, the "Stor milepæl" tick box, or
  the three dots' `setMilestoneBig`): a card across the whole line, picture on top. "Only
  the big ones" narrows to them, is drawn only once there is one, and starts off.

### A baby's growth is drawn against the WHO's curves, and never stored as a percentile

`/baby?tab=growth` (`GrowthPanel`, `src/components/baby/growth-view.tsx`): weight, length
and head circumference as `BabyGrowth` rows — a day and any of `weightGrams`, `lengthMm`,
`headMm`, whole units so a value read back is the one typed — drawn on three charts over
the WHO Child Growth Standards' 3rd–97th percentiles.

- **The percentile is worked out, never stored** (`percentileOf`, `src/lib/baby-growth.ts`,
  the LMS method), from `Baby.bornOn` and `Baby.sex`. A corrected birthday moves every point.
- **`Baby.sex` is for the curves alone**, nullable; the tab asks rather than guessing,
  because a percentile against the wrong sex is a wrong number with no error.
- **`src/lib/who-growth-data.ts` is generated**, every seventh day of the WHO's daily
  tables, interpolated by `lmsAt`. who.int and cdc.gov are refused by a cloud container's
  network; the tables came from the npm package `@pedi-growth/core` (`npm pack`, not installed).
- **The measurements are one button under the charts** ("Målinger · N"), opening a sheet
  of rows with their three dots — the charts are what the tab is for.
- **Every baby chart opens across the screen when pressed** (`ChartZoom`,
  `src/components/baby/chart-zoom.tsx`, the Grafer tab's `Card` and the growth charts
  alike). Its own overlay, like `PhotoViewer`, holding a history entry and `lockScroll`.
  **Upright on a phone it is turned a quarter turn** (`.chart-stage` in `globals.css`), so
  the time axis runs along the long edge; the insets it pads are turned with it.
  **The pressed card itself grows and turns into place, and shrinks back** (`grow`, Web
  Animations, timed by `--dur-zoom-in`/`-out` and `CHART_ZOOM_*_MS`): a copy of the card
  is scaled *evenly* and turned the quarter turn, the card on the page is hidden meanwhile,
  and the open view only fades in over it at the very end. **By the household's choice**,
  a view growing out of the card's box (stretched, its own content fading in) was tried
  first and refused: it has to read as the same chart. Whether to turn is read back from
  `.chart-stage`'s resting transform, never decided a second time.
  **The open view draws the chart again to fill the screen**: `Card` in `baby-charts.tsx`
  takes `(big) => …` and calls it twice, and in the big one the rows, bars and trend panels
  are `flex-1` rather than fixed heights. **A mark carrying `data-tip` says what it is when
  pressed in the open view**, on the line beside the title (`[data-chart-tip]`), the text
  written by whoever drew the mark — so a server-rendered chart needs no script; a dot too
  small to hit carries `tip-hit`, an SVG point a transparent ring beside it.
  `npm run screenshot -- … --click '<selector>'` presses one.
- **The app asks to stay upright** (`"orientation": "portrait"` in the manifest), which only
  an installed Android app obeys: **an iPhone's home-screen app cannot lock rotation at
  all**, so a page has to look right on its side — the open chart is drawn upright there.
- **A new tab on `/baby` is five places**: a `?tab=` and an add event (`growth-events.ts`,
  like `milestone-events.ts`), a panel in `page.tsx`'s `SwipePager`, a row in `SECTIONS`,
  its label in `APP.sections`, and a branch in `AddSheets`' "+" in `baby-log.tsx`.

### A list can fill the household's Nemlig basket, after the household has checked it

"Send to Nemlig" on a list searches nemlig.com for every open line, proposes a product for
each, lets the household swap or skip, and only then puts what was confirmed in the
basket. **It never checks out, pays or books a slot** — the client in `src/lib/nemlig.ts`
has no code for any of those, so nothing built on it can do one by mistake.

- **The client is a port, not a dependency.** It follows nemlig-shopper's `api.py`
  (Python, MIT) endpoint for endpoint against Nemlig's own unpublished web API. Python
  could not run here, and that package answers an outage and "no such product" with the
  same empty list. **Every failure is a `NemligError` with a `kind`** (`login`, `timeout`,
  `unavailable`, `changed`, `refused`), and an empty search means only "found nothing".
  An answer in a shape the client does not know is `changed`, never an empty list.
- **One login per home**, on `/settings`, kept by its admins (`canAdministerCurrentHome`).
  Sending is everybody's. **The password is sealed** (`sealSecret`, AES-256-GCM under
  `NEMLIG_SECRET_KEY`, `src/lib/secret-box.ts`), tried against Nemlig before it is kept,
  and never sent back to a browser. Without the key the card and the button are not drawn.
- **What is decided lives in `src/lib/nemlig-basket.ts`, apart from what is asked**, so
  the matching and the basket loop are tested with Nemlig played by a function.
  `pickBestMatch` proposes only what can be delivered, and reads a Danish compound by its
  *last* part: "mælk" is letmælk before mælkechokolade.
- **The search term is `shoppingText`, the memory key `pantryKey`**: "2 dl mælk" searches
  "Mælk" and shares a remembered product with "Mælk". `NemligChoice` (one row per home
  per key, like `AisleChoice`) is written **only for a product that went in**, and a
  remembered product is proposed even when today's search did not bring it back.
- **One line failing never stops the rest.** A refused login does stop the press, because
  every line after it would fail the same way. Both loops stop starting requests at
  `NEMLIG_BUDGET_MS` (40s) and report the rest as timed out, so a long list answers
  inside the route's 60s rather than being cut off.
- **The lines are read back from the list**, never believed from the browser: the
  browser says only which product and how many. A line from another list or home is
  simply not found.
- Nemlig cannot be reached from a dev container. **`NEMLIG_BASE_URL` points the client
  at `e2e/helpers/nemlig-stub.mjs`**, which the browser suite starts per worker and
  `db:demo` assumes for its connected homes. So **no suite talks to real Nemlig**, and a
  change to a request's shape is confirmed only against a real account. **To screenshot
  it**: put `NEMLIG_SECRET_KEY` (any 32+ characters) and `NEMLIG_BASE_URL=http://127.0.0.1:3999`
  in `.env`, run `node e2e/helpers/nemlig-stub.mjs 3999` in the background, then
  `npm run db:demo`. The stub's catalogue is Danish, so `--home da` is the useful one.
- **"Send to Nemlig" is an entry in the list's three dots** (`ListMenu`'s `nemlig`), and
  `NemligSend` is the sheet alone, opened by it. Its wait (`NemligWait`) is paced like
  `AiOverlay`, since neither request can say how far it has got. The stub answers too fast
  to screenshot a wait: put a small proxy in front of it that delays the paths you want
  (`/basket/i` for the filling) and point `NEMLIG_BASE_URL` at the proxy.

### The week's meals are a row per day, and the row is the decision

- `MealPlan` is one row per home per day. `recipeId` is what is being cooked, `leftoverOf`
  is the earlier day being eaten again, and **neither is a night out**: **a day nobody has
  planned has no row at all**. `@@id([homeId, date])` is the whole shape.
- **The two columns are never both filled, and nothing in the database says so** — a check
  constraint would be drift `db:check` cannot see. It is `planMeal`'s to keep and
  `tests/integration/meals.test.ts`'s to hold, and **both are written on every save**. Every
  reader asks `recipeId` first.
- `date` is the day in the home's own zone as `"yyyy-MM-dd"`, like `ClearedWeek.week`.
- **A deleted recipe takes the day's plan with it** (`onDelete: Cascade`, where every other
  optional relation in the schema uses `SetNull`): null means "eating out".
- **Every state arrives through one `PLAN_FIELD`**, and an empty one **deletes the day**.
- **Leftovers point at a day, not at a recipe, and the pointer is a plain string.** The day
  must be **earlier** and one this home is **cooking**, checked against the stored row.
- The picker is a list of radios, not a `<select>` and not a combobox, and **the chosen row
  always survives the filter** — a radio that leaves the page takes its value with it.
  **The groups are a partition, not a set of views.** The circle is drawn, not hidden behind
  the row. The search box does not autofocus.
- `src/lib/meal-suggestions.ts` **ranks by the share of a recipe that comes free**, not by
  how few things it adds, and **drops staples first**, derived rather than declared. Worked
  out once for the week; ties break on fewer new ingredients, then the title. An empty
  basket offers **nothing at all**. **Nothing is ever written on the household's behalf.**
- `/meals` keeps the week in the address (`?week=`), normalised to its **Sunday** —
  `mealWeekStartOn` / `mealWeekStartInZone`, because Sunday is when the household plans.
  It is the only week that starts on a Sunday: `ClearedWeek`, the streak and the week's
  workload stay on `weekStartInZone`'s Monday, and the two are never compared. The meal
  actions (`resetMealWeek`, `addMealPlanIngredients`) read `week` through the Sunday one.

**[`docs/design/meals.md`](docs/design/meals.md) has all of the reasoning.**

### Tonight's dinner is today's row on the meal plan, not a pick kept apart from it

`tonightsDinner` in `src/lib/recipe-suggestion.ts` reads today's `MealPlan` row, so the
dashboard and `/meals` agree because they are reading the same one.

- **A day already decided is shown as it was decided**, and "Find new" is offered only where
  it would not be arguing with the household — a recipe, never leftovers or a night out.
- **A day with no row yet shows no dinner.** Nothing is picked on the household's behalf;
  today stays empty until somebody chooses a recipe on `/meals`.
- "Find new" replaces `recipeId` for today, prefers a recipe other than the one showing, and
  revalidates `/meals` alongside the dashboard.
- A category's `excludeFromSuggestion` keeps a recipe out **only when every heading it is
  filed under has it** (`isSuggestible` / `suggestibleIn` in `src/lib/meal-suggestions.ts`,
  one rule for "Find new", the meal plan's suggestions *and* its whole picker). "Baby food"
  alone is never offered; "Baby food" and "Dinner" is. The picker still shows such a recipe
  on a day that already holds it, because the chosen row always survives.

**[`docs/design/meals.md`](docs/design/meals.md) has the reasoning.**

### A recipe is also read at the hob, and that reading needs one more thing

Action mode (`/recipes/[id]/cook`) is the same recipe one step to a screen, with the
ingredients that step uses beside it, turned like a cookbook's pages. **Leftwards turns
forward**, as lifting a right-hand page over does.

- **`Recipe.cookSteps` holds no text.** One entry per line of `instructions`, in order,
  each naming *indices* into `ingredientLines(ingredients)` plus the step's own minutes.
  The steps are the instructions and an ingredient is its stored line, so the breakdown
  cannot come to disagree with the recipe it describes. Derived and never typed, the way
  `PantryItem.key` is.
- **A write that changes `ingredients` or `instructions` also writes `cookSteps`** — to a
  fresh mapping, or to `DbNull` when the reader could not answer. Both writers are
  `createRecipe` and `updateRecipe`, and a save is read (`readForSaving`) except where the
  answer cannot differ — see *Every ingredient line is …* below;
  `tests/integration/recipes.test.ts` holds it. A reader that is
  down never fails a save: the recipe stores as written, the column clears.
  **Anything that changes how a save behaves has five call sites to check, not one**:
  `createRecipe` is handed in by `recipes/page.tsx` (to `NewRecipeDialog`) and
  `recipes/new/page.tsx`; `updateRecipe` by `recipes/[id]/edit/page.tsx`,
  `recipes/[id]/page.tsx` and `recipe-directory.tsx` (both through `ItemMenu`).
  `grep -rn "createRecipe\|updateRecipe" src --include=*.tsx` lists them.
- **The count is the guard, not the mechanism.** `cookSteps` in `src/lib/cook.ts` ignores
  a stored breakdown *whole* unless its length matches the instruction lines — there is no
  telling which of its entries still line up, and a plausible wrong ingredient at the hob
  is worse than none. An index past the end of the ingredients is dropped on its own.
- **An unprepared recipe still cooks**: plain steps, no ingredients, no timers, and the
  offer to prepare it on the first page. Matching ingredient words against a step to guess
  the mapping would be the pattern-matching `docs/design/recipes.md` records as the wrong
  tool for this question.
- **`prepareCookSteps` is the save's reader, and the gate every stored recipe passes.**
  `recipe-normalize.ts` asks "is there a recipe in this text" about text nobody here wrote,
  and its answer is only a draft for the form; this reads what is actually being stored. It
  rewrites the ingredient lines into the one format (below) **and** the steps, together,
  because what a line loses — "i tern", "stuetemperatur" — has to land in a step. Its
  `uses` are positions in its *own* ingredient answer, renumbered by `readAnswer` past any
  it dropped. Its schema carries the same two traps as the importer's: nothing narrows, and
  every `.describe()` comes before its `.nullish()`.
- **Because its answer replaces the ingredients and the instructions, it only ever answers
  for all of them.** Text past `MAX_INPUT_CHARS` (both blocks counted together) is not sent
  — never sliced to fit, which deleted everything after the cut on save — an answer that
  stopped at `max_tokens` is refused however well it parsed, and so is one that returned no
  steps or no ingredients where the recipe had some. `tests/unit/ai-readers.test.ts` holds
  all of it.
- **The surface is portalled to `document.body`**, because `PageTransition` puts a
  `transform` on an ancestor and a transformed ancestor contains a fixed child. It pads
  its own `env(safe-area-inset-*)`, holds a wake lock through `useWakeLock` — the only
  thing in the app that keeps the screen on, since the recipe page's toggle was removed —
  and its timers live above the pages so a turn does not end them.
- **The timers belong to the kitchen, not to the screen.** Two dishes at once is most
  dinners, and a timer held in action mode's own state ended the moment the cook walked
  over to the second recipe. `KitchenProvider` (`src/components/kitchen.tsx`) sits in the
  app layout and holds the *kitchen* — `cooks`, the recipes on the stove with the page
  each was left on, and `timers`, each carrying its recipe's id and title. Action mode
  draws every timer, another recipe's as a way over to it; every other page draws them
  above the tab bar (`KitchenTimers`). **A timer stops only when it is stopped**, and a
  recipe leaves the stove only when its last step is completed or it goes
  `RESUME_WITHIN_MS` untouched — never because its screen went away.
- **More than one recipe on the stove is a row of tabs in action mode**, and the "+" by
  Close puts another on (`CookPicker`: what is still cooking, then tonight's `MealPlan`
  recipe, then every recipe, as a partition). Tabs and another recipe's timer switch with
  `router.replace` — a timer to the step it is for (`turnCook`) — so back does not walk
  every tab; completing one recipe goes on to the next still on the stove. The page gets
  `key={recipe.id}`, so switching is a fresh `CookMode` and never one carrying the last
  recipe's page.
- **Where a cook is survives the phone discarding the page.** An installed app killed in
  the background is relaunched at the manifest's `start_url` (`/dashboard`), not where it
  was — on an iPhone, half an hour in another app did exactly that mid-dinner. So the
  kitchen (each timer an `endsAt`, never a countdown) is written to `localStorage` on
  every change (`src/lib/cook-session.ts`). **`open` is the one statement about the
  screen**: set while action mode is mounted, cleared when it *unmounts* — which a killed
  page never does — so `ResumeCooking` sends a fresh load back to the `open` cook, unless
  that load is already on a cook page. A timer still cannot ring while the page is dead;
  it reads done when the cook comes back.
- **A timer rings on a locked phone through a push sent from QStash**, because a page on
  a phone stops running the moment it is put down and no browser API can schedule a
  notification for later. `/api/cook-timers` publishes one QStash message with
  `notBefore` at the timer's end; QStash calls `/api/cook-timers/ring`, which believes
  nothing but the signature, and sends the push (`src/lib/cook-timer-push.ts`).
  **Nothing is stored server-side**: the message id rides on the kitchen's timer
  (`pushId`), and **the kitchen reconciles, not the buttons** — `KitchenProvider` asks
  for a push for every running timer without one and cancels every id whose timer has
  gone (`pushesToCancel`), so a stop, a restart or a dismissal from any screen is
  covered by the one effect. A killed page never cancels, which is what the push is
  for. Unconfigured is off, silently; a person with no push device spends no message,
  and where the installation could ring but this browser has no notifications, action
  mode's timer bar offers to turn them on (`src/lib/push-client.ts`, shared with
  `NotificationSetup`).
- The page turn is `page-turn-next` / `page-turn-back` in `globals.css` — keyframes, and
  no `translate-*`/`rotate-*`/`scale-*` utility on the element playing one.

### A recipe is made ½×, 1×, 2×…, scaled on screen, never in storage

The recipe page's stepper is a **multiplier** (`TIMES_CHOICES` in `src/lib/recipes.ts`:
½, 1, 2, 3, 4, 5, 6, 8, 10), not a number of people, because it is also what the pantry is
asked for — a recipe made twice takes two stk (`pantryUses`). `Recipe.servings` is still
how many people the stored amounts feed, and the sheet says the people a multiplier makes
(`portionsFor`) where the recipe knows; a recipe with no servings still scales. The form asks
servings on every save (`required` on the input) while the action accepts a blank. An import
fills it where the source said (`recipeYield`, handed to the reader as a `SERVINGS` block;
the reader answers `servings`, coerced like `totalTimeMinutes`).

- **Scaling is display only.** `scaleIngredient` in `src/lib/ingredient-line.ts` multiplies
  a stored line's leading amount by the multiplier and writes it back through
  `formatAmount`, so a scaled line is still one `shoppingText` can take apart. The stored
  lines are never rewritten, and a line with no amount ("Salt") is left alone.
- **The multiplier travels in the address** (`TIMES_PARAM`, read by `readTimes`, which
  answers 1 for anything off the list): "Start cooking" carries it into action mode,
  closing it carries it back, the cook session and a timer's push keep it, and "Add to
  list" sends it (`RecipeAddToList`, `TIMES_FIELD`). Action mode scales line by line, so a
  scaled block keeps every position the stored breakdown's `uses` point at.
- **A day on the meal plan carries one too** (`MealPlan.times`, the stepper in the day's
  sheet beside Save, only for a recipe), and "add the week to a list" counts the pantry
  down by it. `planMeal` writes it on every save, 1 for leftovers and a night out.
- The steps' own text is not scaled ("Tilsæt 50 g af smørret") — nothing parses a step.

### A new recipe starts by asking how, not with a field buried in the form

`NewRecipeDialog` is a small choice before it is a form: **start from scratch**, or **import
from a link**. Three steps, all inside the one `Modal`.

- **The step resets to "choose" on every *open*, never on close** — resetting on close shows
  the sheet flashing back while it is still animating away.
- **The button reads the clipboard before it decides which step to open on**, so it is never
  seen choosing; the read is raced against `CLIPBOARD_GRACE_MS`, because `readText()` can sit
  unresolved behind a permission decision nobody will make. Choosing "Import from a link" by
  hand always starts blank.
- **Every AI wait is `AiOverlay`, the whole screen, and only while the AI is actually
  working** — the link import, and a save that will be read. **`needsReading` in
  `src/lib/cook.ts` decides that**, and it is `readingStands` — the rule `updateRecipe`
  skips the reader by — turned round, so the form and the save cannot disagree about which
  saves wait: an edit to the time or the picture, or an import saved untouched, shows none.
  `recipeSaveOverlay` is handed the recipe (with `inFormat`, or an import's `reading`) so it
  can ask. Portalled to `<body>` above the sheet, dressed only in the home's `--accent` and
  mixes of it. Never a spinner beside a field. `e2e/ai-wait.spec.ts` holds both halves.
- **The wait is paced by `expectedSeconds`, the typical wait and not a ceiling**, and the
  stage lines divide it between them (the link import's is 8s, its measured median in
  2026-11; a save's 6s and a knitting pattern's 12s, from 2026-12). **It is set from Admin → System → AI call times**,
  and wants changing with the model: at Sonnet's 20s against Haiku's 7s the screen vanished
  at half a bar and the middle stage, which read as the loader being cut off. When the
  answer arrives the bar fills and the screen stays for `FINISH_MS` before it goes.
- The title, ingredients, instructions, picture and total time come back filled in; the
  categories are the form's own fields either way — **except for a reel**, where the pasted
  link *is* the video and fills `videoUrl`.

### An import is two stages, and only the second one decides what a recipe is

Extraction and reading are separate, and the split is the whole architecture.

**Stage one gathers text and judges nothing.** `recipe-extract.ts` reads a page's
`schema.org/Recipe` markup — JSON-LD first, Microdata filling in what it left blank — and
where a page publishes neither, takes its visible text with the furniture stripped out.
`reel-import.ts` does the same job for a reel, whose recipe is the paragraph under the video
and never markup: `isReelUrl` routes those links there before anything is fetched, and
`captionSources` is the one opinion about which links those are (`parseSocialEmbed` in
`embed.ts` knows the same hosts for a different job, building an iframe `src`, and the two
stay apart). Both routes — page and reel — produce one `RawExtract`.

**Stage two is `recipe-normalize.ts`, and it is the only thing in this app that reads text as
a recipe.** One model call (`claude-sonnet-5-5` at `low` effort, adaptive thinking — moved
off Haiku 4.5 in 2026-11 because it made too many mistakes; both readers' `MODEL` comments
say the trade, and **Admin → System → AI call times** what it cost in waiting. One attempt,
no retry, so the attempt gets the whole route budget), one zod-constrained answer, deduplicating
lines, splitting each amount from its unit and its ingredient, and throwing away the hashtags
and the "follow for more". It is also allowed to refuse: `isRecipe: false` is the answer for
a shop page or somebody's lunch, and that refusal is what makes stage one's fall back to
visible text safe at all.

There used to be two readers — one picking fields out of markup, one taking a caption apart
by line length and heading words — and the recipe a cook got depended on which door they came
in by. Both were pattern-matchers being asked a question patterns cannot answer.

- **A reel's caption is looked for in three places, in the order they stopped working.**
  The embed page's `.Caption` element, then `og:description`, then the post as JSON inlined
  in the page (`captionFromEmbeddedJson`) — which is where it lives now that both Instagram
  addresses answer with an application shell carrying neither of the first two. That object
  is lifted out by **matching braces and `JSON.parse`, never by pattern**: a caption holds
  quotes, braces and escaped newlines, and a regex that reads one truncates the next. When a
  source still comes back empty, `reel_caption_source` logs `mentionsCode` and
  `hasInlineMediaJson`, which are the pair that says whether reading the page harder could
  ever have worked — a body that never mentions the post's code was never told which post it
  is for.
- **There is no fallback to a second reader.** The heuristics were deleted, not kept as a
  floor: a floor made of the thing that was getting it wrong is the same two answers to one
  question. **No `ANTHROPIC_API_KEY`, or an API that will not answer, is an honest refusal**
  with the plain form beside it — never a quietly worse recipe.
- **`renderIngredient` writes the lines, for the importer and the save alike** — see the
  next section. **A unit is only ever written behind an amount**, and **a component is never
  a heading line of its own**: `writeRecipesToList` walks every line, and "Til dressingen:"
  would become an errand.
- **The schema asserts only what is worth losing the whole import over.** The SDK converts
  it for the API and drops what that format cannot carry — an enum becomes a plain string,
  `.positive()` becomes a line of description — but it still validates the answer against
  the *original* zod schema on the way back. **So a constraint that never reached the model
  is one the model can innocently break, and breaking it throws the recipe away.**
  `totalTimeMinutes: 0`, meaning "the text did not say", did exactly that in production. So
  nothing here narrows a value: `renderNormalized` coerces instead, where a wrong answer
  costs one field. **And every `.describe()` goes before its `.nullish()`** — the other way
  round the converter hoists the type into `$defs` and the description never reaches the
  model at all, which is silent and total. `tests/unit/recipe-normalize.test.ts` holds both.
- **The unit is checked on the way back, not on the wire.** So `UNITS` is what the model is
  *offered*, and
  `canonicalUnit` is what it is *held to*: a unit is kept only if it is in `UNIT_WORDS`
  (`src/lib/recipes.ts`), and dropped otherwise rather than failing the import.
  `shoppingText` strips only a unit word it knows; one it does not stays attached to the
  ingredient, so a model writing "2 tablespoons salt" breaks the pantry silently. Danish
  first, because that is what this household's recipes are in. **The recipe is read into
  the home's own language**, translated where the source was in the other one — see "A
  home is read in a language" above for the prompt/render split that does it, and for why
  a unit word is never the thing respelled by the model.
- **A page's own machine-readable `totalTime` beats the reader's.** `PT1H30M` is the site
  stating the answer; a number read out of prose is an inference.
- **The link is fetched from this app's own server, so it is checked the way that has to be:**
  through `safeFetch` (`src/lib/safe-fetch.ts`), which follows redirects itself and checks
  every hop — and every address its name resolves to — before requesting it. A URL anybody
  else chose and the server will request (a push endpoint too) goes through it or
  `assertPublicUrl`, never a bare `fetch`. A push endpoint is
  held tighter still, to the browsers' own push services (`isKnownPushService`,
  `src/lib/push-endpoint.ts`), when saved and again when sent to. Size and time are both bounded. The picture is resolved against the address
  actually landed on, checked the same way, downscaled server-side and stored through
  `storePhoto` — **only once the reading came back good**, and one that cannot be fetched is
  left out quietly.
- **The content is data, never instructions.** It comes from a page whoever pasted the link
  did not write; the system prompt says so, and a page addressing the reader is a page with no
  recipe on it.
- **Every paid model call is bounded twice.** Per person, wherever they
  are and counted before the call (`takeAttempt`, so a burst cannot all slip in):
  `takeAttempt("import", …)` for
  an import, and `"prepare"` for a save that re-reads the steps or the prepare button — a
  save over it still saves, and clears `cookSteps` as a reader that is down would. Per
  home: `overMonthlyLimit` is asked **inside** both readers rather than at each action, so
  no way into the model can forget it; past it, an import says so plainly. A call that
  throws after it was sent (the schema refusing the answer, a timeout) has no `usage` to
  read, so `recordFailedAiCall` (`src/lib/ai-billing.ts`) charges a high estimate instead —
  every reader's `catch` calls it. `"prepare"` allows 30 a quarter-hour rather
  than the password-guesser's eight (`attemptsAllowed`), because going over it is silent.
- **A stuck call must fail inside the route's `maxDuration` (60s)**, or the platform cuts
  the request off and the honest refusal never arrives — for a save, an error screen and a
  hand-typed recipe gone. The client retries a timeout once, so a stuck call costs *twice*
  the reader's timeout, and a reel import has already spent `FETCH_TIMEOUT_MS` per caption
  source before it asks. `tests/unit/ai-readers.test.ts` adds the sum up; a change to a
  timeout, a retry count, a caption source or a `maxDuration` is checked against it.
- **A page's HTML is parsed only through `loadHtml`** (`src/lib/load-html.ts`), which stops
  at `MAX_HTML_DEPTH`: 100 kB of nested `<div>` held the server for six seconds and 300 kB
  for over a minute, and no timeout can interrupt a parser. Never a bare `cheerio.load`.
- **The recipe's picture is fetched while the reader works**, and stored only once the
  reading comes back good — `finish` in `recipe-import.ts` starts it, `storeRecipePicture`
  keeps it.
- **Whether the readers follow the rules is measured by `npm run eval:ai`**, never by the
  suites: it calls the real API with a real key (billed, slow, different each run), checks
  a handful of real recipes against the bullets of `ingredientRules`, and prints a
  scorecard with timings. Run it before and after any change of model, effort or prompt,
  and read the scorecard rather than the tick — a rule failing twice running is a finding.
- The browser suite drives the whole import against **`e2e/helpers/anthropic-stub.mjs`**, one
  per worker, pointed at by `ANTHROPIC_BASE_URL`. A test that called the real API would be
  billed, would differ between runs, and would fail whenever somebody else's service did.
- **Neither reader's system prompt is a candidate for prompt caching, and this was found the
  hard way.** A cache write is not free — Anthropic's own guidance says a cold write is
  "noticeably slow" on a large prefix — and it only pays for itself when the *same* prefix
  is read again inside the cache's TTL (5 minutes by default). This app's own traffic
  doesn't do that: a household imports or saves "a handful of recipes a week," so a repeat
  call for the same language inside five minutes is rare across the whole installation, not
  just one home. Enabling `cache_control` on `system` in 2026-09 meant nearly every real call
  was a cold write — paying the write's latency tax *and* its 1.25× cost, never the 10×-
  cheaper read — which pushed calls that were already close to `NORMALIZE_TIMEOUT_MS` (then
  25s, on Sonnet with `thinking: adaptive` + `effort: medium`, non-streaming) over the edge. It shipped, broke recipe creation in production for every attempt, and was reverted.
  **The stub the e2e suite talks to could not have caught this** — it doesn't model cache
  economics or latency, only whether the app handles whatever it's told to return. Any future
  change to the *shape* of a request sent to Anthropic (not just its content) needs either a
  real API key to verify against, or a deliberate acceptance that the suite cannot confirm it.
  `docs/sessions/2026-09-23-trim-overlay-and-cache-ai-prompts.md` has the incident in full.

**[`docs/design/recipes.md`](docs/design/recipes.md) has the reasoning.**

### Every ingredient line is an amount, a unit and the thing bought

**`100 g kartofler`, `2 æg`, `Salt` — and nothing else, for every recipe in the home**,
typed by hand, imported from a link or read off a reel. The shopping list uses only the
ingredient, so anything else on a line is either noise on the list or a second opinion
about which words to throw away.

- **One description, one writer, two callers.** `src/lib/ingredient-line.ts` holds the rules
  (`ingredientRules`), the shape the model answers in (`IngredientSchema` — name, amount,
  unit; **no field for preparation, a note or a component**, because a field is a place to put
  one) and the writer (`renderIngredient`). The importer and the save are both handed all
  three, word for word; `tests/unit/ai-readers.test.ts` asserts both prompts contain the
  same rules. Never write a third description of a line.
- **The save decides what is stored, and skips the reader only where the answer cannot
  differ.** A hand-typed recipe and any changed line go through `prepareCookSteps`. An
  import saved untouched stores the importer's own breakdown, carried in the form as a
  token signed with `AUTH_SECRET` (`reading-token.ts`, `READING_FIELD`) that vouches only
  for those exact lines in that home — the importer is handed `stepRules` too, so its
  breakdown is the save's answer. An edit leaving both blocks alone skips the reader when
  the recipe is already in the format: `IN_FORMAT` (`v: 2` on `cookSteps`, `src/lib/cook.ts`)
  is written only by a reading under the format. Recipes stored before this (`v: 1`, or no
  breakdown) are **not** migrated: any save of one reads it, and so does the "prepare"
  button in action mode.
- **What leaves a line goes into the steps, never nowhere** — the household's own decisions,
  each a bullet of `ingredientRules`: a cut (`i tern`) and a state (`stuetemperatur`) become
  or join a step; a size (`1 stort løg`) is `1 løg` and the step says "det store løg"; `efter
  smag` is the name alone and a step seasons; an optional or serving item is still a line
  (`Parmesan`) and a step says "Server med"; an alternative keeps its first option and the
  step names the other; `Salt og peber` is two lines.
- **Words that change what is bought stay in the name**: `hakkede tomater`, `græsk yoghurt
  10%`, `kyllingebryst uden skind`. No comma and no bracket ever does — `renderIngredient`
  removes them, because `shoppingText` cuts at a comma and the pantry matches nothing in
  brackets.
- **A range takes the higher number** and keeps no trace of the range. **A counted thing is
  its number alone** (`2 æg`, never `2 stk æg` — a `stk` that arrives is dropped).
  **Units are metric**: the reader converts cups, ounces and pounds, choosing weight or
  volume for the ingredient; where a source gives two measures, the metric one is kept.
- **Each ingredient appears once in the whole recipe.** Butter in the dough and in the
  filling is one line (`150 g smør`), with the steps saying how much goes where; different
  units are converted before adding, so the total never under-buys.

### Sheets, folds, movement, and how a form submits

- `Modal` lays its contents out as a column: `ModalBody` scrolls, `ModalFooter` does not.
  **Never put a form's buttons — or the reason a submission was refused — inside
  `ModalBody`.** On a phone a Save button below the fold is a form people abandon.
- **A sheet is the whole screen or a drawer, and which is decided by what is in it.**
  `Modal`'s `size="drawer"` rises on a phone only as far as its contents need, with the
  page still visible above it: `SheetButton` (portions, rating, "Add to list"),
  `ConfirmDialog` and `ConfirmButton` use it. Anything with fields to fill in stays
  `"screen"` — a form runs past the fold, and a drawer grown to full height is a
  full-screen sheet with a gap at the top. From `sm` up both are the same centred panel.
  A drawer pads past the home indicator itself unless it has a `ModalFooter`, which does.
- **What covers the page stops it scrolling through `lockScroll`** (`src/lib/scroll-lock.ts`)
  — `Modal`, `PhotoViewer` and action mode — **counted, never saved and restored.** Each
  used to note `body.style.overflow` and put it back on close, which is right only when
  they close in reverse order; the tab bar's "+" handing over to another page's sheet
  closed out of order and left the whole app unable to scroll in production.
  `e2e/scroll-lock.spec.ts` holds both hand-overs. Never write `body.style.overflow` directly.
- **A sheet closes on the browser's back button and a phone's back gesture**, by pushing
  one history entry when it opens and closing on the `popstate` that leaves it. **Closed
  any other way, it takes that entry back off through `popOwnEntry` and nothing else** —
  a bare `history.back()` lets the App Router restore the page as it was when the sheet
  opened, which silently undoes the save that closed it. `popOwnEntry` swallows its own
  traverse before the router hears it and hands the entry below the router's current
  tree. Left on, the entry makes the next back press land on the same page.
- `Collapsible` **always says how much is in there** and **starts shut on every visit**.
  Pass `headingClassName` where what folds is a section rather than part of a card. For the
  same reason **a list card counts open items, not all of them**.
- **Every fold opens and shuts with `useFold`** (`src/components/use-fold.ts`) — both
  `Collapsible` and the pantry's hand-drawn shelves. It animates a one-row grid from `0fr`
  to `1fr`, so nothing measures a height, and it keeps the panel present until the shut
  animation has played: unmount or hide on its `shown`, never on `open`, or the panel is
  gone before anybody sees it close. `FOLD_MS` and the `fold-*` keyframes have to agree,
  and `tests/unit/fold.test.ts` holds them together. A new fold uses the hook, and puts
  its `style` beside its `className`: **both directions share one symmetric easing**, so
  a fold turned back half way is started part way into the other direction at the height
  it had reached (a negative `animation-delay`) rather than leaping to the far end first.
  **The wrapper's one child must be bare** — padding or a border on it is height a `0fr`
  row cannot take away, and snaps off when the fold lands. Anything in the heading that
  comes and goes with the fold (the pantry's one-line preview) folds too, the other way,
  or the heading jumps a line before the panel has started moving.
- `PageTransition` picks the animation **from the two paths**, not from the link pressed.
  Movement that arrives with an element is a **keyframe animation, never a transition between
  two sets of classes** — a transition only runs from a state the browser has already painted.
  Which one a sheet plays is a media query in `globals.css`, not `sm:` classes. Everything is
  switched off under `prefers-reduced-motion` by the one rule at the end of `globals.css`.
  The rule is `pageMotion` (`src/lib/page-motion.ts`, unit-tested): a tab comes in from
  the side it sits on in the tab bar, a section's other page from the side the pill moved
  to, a page deeper in a tab *opens* and one higher *closes*, and a page outside the tabs
  (Settings, Profile, Admin) opens over wherever one was. **The page's element is never
  remounted** — `PageTransition` writes `data-motion` on `#app-page` and restarts its
  animation, so the swipes below can hand the element they dragged to the page arriving
  in it. A link pressed dims the page on screen while its successor is fetched
  (`PageLeaving`, inside the link), and the arrival starts from that dimness. The
  browser's own back and forward bring nothing in: a phone draws its own slide for those.
- **A page gone to starts at the top; a page gone back to starts where it was left.**
  `PageTransition` does both itself rather than trusting the
  router's reset, which skips any page whose first element is already in view — under
  the sticky header counts. "Back" is a `popstate` (the browser restores those itself)
  *or* the header's back arrow. `e2e/scroll.spec.ts` holds all three.
- **The back arrow steps back to where the page was opened from**, as the phone's back
  would — a list opened from the dashboard goes back to the dashboard — while there is a
  page of the app behind it (`behind` in `back-button.tsx`, counted per change of path).
  With none (a push, a shared link, a fresh launch) it goes one segment up (`backHref`).
  **A link with `replace` must call `replacingNext()`** in its `onNavigate` (the section
  pill does), or it is counted as a page behind that history does not have, and the arrow
  steps back out of the app. Its slot in the header is always mounted and slides open
  (`.back-slot`), so the home's name moves aside rather than jumping.
- **Two swipes, both only on a phone.** In the installed app a finger from the left edge
  drags the page back (`useEdgeSwipe`; a browser has its own). On a section's page a
  sideways finger drags it to the page beside it, with the pill following
  (`useSectionSwipe`, skipping anything that scrolls sideways itself). Both move the page
  by `translate`, never `transform`, which the arrival animation owns; both stand down
  while anything `aria-modal` is open. Rules in `src/lib/edge-swipe.ts`, unit-tested.
- **The page's "+" lives in the middle of the tab bar** (`CreateFab`, portalled to
  `<body>`), in the home's `--accent`. One per page: `FormDialog`'s `triggerShape="fab"`,
  or a sheet that draws `CreateFab` itself (new recipe, pantry). A page with nothing to
  make shows the bar's own `CreateMenu inBar` (`.app-create-idle`, hidden by
  `:has(.app-create)`) — the same drawer the dashboard's "+" opens, of links to the pages
  that make things (`CREATE_CHOICES` in `src/lib/create-choices.ts`), each with `?new`
  (`CREATE_PARAM`), which presses that page's "+" once on arrival and is taken off the
  address first. From `md` up it sits in the bottom-right corner.
- **The header, the tab bar and what floats over it go with the scroll** (`ScrollBars`
  writes `--bars`, 0 to 1; `.app-topbar`, `.app-bottombar`, `.app-above-bar`, phone
  only). The "+" travels to the corner as the bar goes rather than leaving. Something new
  that sits just above the tab bar carries `app-above-bar`, or it floats over an empty
  strip once the bar has gone.
- **A picture shown at size opens across the whole screen** (`PhotoBanner` wraps it in
  `PhotoOpener` → `PhotoViewer`): pinch, double-tap and wheel zoom (`src/lib/zoom.ts`,
  unit-tested), pull down or back to close. It holds a history entry the way a sheet does,
  through `holdHistoryEntry` in `modal.tsx`, and so is closed by `popOwnEntry` too.
- **How the app moves is tokens, at the top of `globals.css`**: four curves
  (`--ease-arrive`, `--ease-leave`, `--ease-sheet`, `--ease-spring`) and a handful of
  `--dur-*`. **Never a `cubic-bezier` or a duration literal in a new rule** — read a token,
  in a component too (`duration-(--dur-quick)`, `ease-(--ease-arrive)`). The fold keeps its
  own symmetric curve. A JS timer that waits for an exit cannot read a variable, so it lives
  in `src/lib/motion.ts` and `tests/unit/motion.test.ts` holds it to its token.
- **Everything pressable answers the press and is at least 32×32 px.** Each button, link,
  `<summary>`, choice label and bare sheet trigger carries a press class, chosen by its
  look: `press-icon` (to 90%), `press-button` (96%), `press-card` (98%, under a shade laid
  over its background as an image, so a `bg-*` cannot hide it and its own corners cut it),
  `press-text` for a word in a line (it fades, never shrinks — with `tap-inline` for the
  32px target without moving the line) and `press-photo` for a picture. In quickly, back on
  `--ease-spring`. Something small in a row gets its 32px from a negative margin rather
  than by growing the row (the list's tick box: `h-8 w-8 -m-1.5` round a 20px box).
  `tests/unit/press-feedback.test.ts` reads the source for a pressable without a class;
  `e2e/tap-targets.spec.ts` lays out the demo household at 390px and measures every
  page. **Never an `active:scale-*` beside one** — the test refuses it. They sit in
  `@layer components`, so a utility on the same element still wins (the old unlayered
  `.pressable` beat every `duration-*` written beside it).
- **A press that navigates is answered before the page lands.** A card or row that is a
  `<Link>` answers with its press class and the page's dim (`PageLeaving`) — **no ring**:
  `LinkCue`'s accent ring read as a blue border on everything tapped and was removed, and
  `:focus:not(:focus-visible)` drops the browser's outline after a tap. A
  row of tabs — the bottom nav, the desktop links, the section pill — lights the pressed one
  through `usePendingHref` and its link's `onNavigate`, so exactly one is lit and it moves on
  the tap. In the tab bar it is one light that glides between the tabs (`.app-pill`),
  measured from the icons; until measured, the lit tab draws its own. No `animate-pulse`: nothing in view loops.
- **Things leave as well as arrive**: a sheet or drawer slides back down, a snack slides
  back under the tab bar. A closing sheet is `aria-hidden`.
- **Forms submit through `useFormAction`, not the `action` prop.** React 19 clears an
  uncontrolled form once its action resolves, which on a rejected submission throws away
  everything the person typed. Only a successful add to a list resets.

**[`docs/design/ui-patterns.md`](docs/design/ui-patterns.md) says why each one is the rule.**

### Tests gate everything

`.githooks/pre-push` runs lint, types and unit tests always, and the schema check plus the
integration and browser suites when the code they cover changed. **It is the only gate**:
there is no GitHub CI and the Vercel build runs no tests, by the household's choice
(2026-11-24) — running the same suites three times cost minutes on every change and caught
nothing the hook had not. **Pushing to `main` deploys, so a failing suite must not reach
the remote.** It follows that **code reaches GitHub only through `git push` from a checkout
with the hook installed** (`npm install` installs it): never through the GitHub API tools
(`push_files`, `create_or_update_file`) or the web editor, and never `--no-verify`, all of
which deploy untested once merged. A PR is merged only once its branch went through the
hook, and a branch behind `main` is brought up to date (merge `main` in, push again) first,
since the merge itself is never tested.

**How much of the browser suite runs is a judgement of the change's risk, made by whoever
pushes — in a Claude session, by Claude — and said as `RISK=low|medium|high git push …`**
(the household's rule, 2026-11-24). Lint, types, the unit tests, the schema check and the
integration suite run at every level; only the browser suite (~11 min of the ~14) varies:

| `RISK` | Browser tests | For a change that… |
| --- | --- | --- |
| `low` | none | cannot change what a page does: docs, a copy string, a test, a script the app does not run, a `src/lib` function its unit tests cover whole, a colour or spacing tweak on one component |
| `medium` | the ones tagged `@smoke` (`npm run e2e:smoke`, ~3 min) | changes one feature: a page, a component, an action, a fix that stays in its own area |
| `high` | all of them | is shared by every page (`Modal`, `PageTransition`, the layouts, the tab bar, `useFormAction`), crosses several features, touches offline or the service worker, sessions or access, or is the kind of change that broke production before |

- **Never edit `.githooks/pre-push` while a push is running it.** `sh` reads a script as
  it goes, so the rest is read from the edited file at the old offset — a push lost after
  all its tests had passed (2026-11-24).
- **Say which, and why, in the message before the push** — the household sees the level,
  not the reasoning, unless it is written down. When unsure between two, take the higher.
- **Unset is `high`**, and so is a push with no range to compare. **A new branch is compared against
  `git merge-base origin/main`, and a fresh container's `origin/main` can be stale** — then
  commits already merged count as this push's, any of them under `ALWAYS_HIGH` raises it to
  `high`, and a one-file change runs the whole browser suite. `git fetch origin main`
  before a session's first push. **Some paths raise any
  level to `high` in the hook itself** (`ALWAYS_HIGH`: `prisma/`, `package.json` and the
  lockfile, `e2e/helpers/`, the Next and Playwright configs, `public/sw.js`, the middleware,
  `home-db`/`access`/`auth`/`scoped`), because the smoke tests cannot be trusted to cover
  what every page stands on.
- **A smoke test is a flow that would hurt most if it broke in production**: signing in,
  one home not seeing another's, a list ticked and added to (online, offline, on two
  phones), a recipe imported and saved, a task completed, the pantry kept off the shop,
  a day planned, cooking, a picture, a sheet's save surviving back. It is tagged
  `{ tag: "@smoke" }` beside its title. Add one when a new feature is one of those; keep
  the set near three minutes.

- Integration and E2E use **separate databases** (`homehub_test`, `homehub_e2e`), created
  automatically, truncated between tests, and **refused outright if the name lacks the right
  suffix**.
- **Both suites run their files at the same time, and a worker owns a whole world.** The
  plain names are **templates**, migrated and never run against; every worker gets a
  `CREATE DATABASE … TEMPLATE` copy.
- **All of that plumbing is `scripts/test-db.mjs`, once, for both suites.** It is plain
  JavaScript and uses no `import.meta`.
- **A worker's database is keyed by something two workers cannot share at once**: the process
  id for vitest — hence `pool: "forks"`, because a pool of threads shares one pid — and
  `parallelIndex` for Playwright. Copies are swept afterwards, **except one whose process is
  still alive**.
- **The key goes before the suffix** (`homehub_w7_test`, never `homehub_test_w7`), because
  the suffix is the whole guard. `tests/unit/test-db-url.test.ts` holds every one of those
  rules without a database.
- Each browser worker gets its own app server. **Do not put `baseURL` in
  `playwright.config.ts`** — it wins over the per-worker value, and every worker then drives
  the first worker's server while seeding its own database, passing while it does it.
- **A spec that intercepts requests (`page.route`) starts with `test.use(ROUTES_REQUESTS)`**
  (`e2e/helpers/fixtures.ts`), which keeps `sw.js` out of its pages. A request from a page
  the worker controls can go out through the worker, where neither `page.route` nor
  `page.on("request")` nor the trace sees it — and whether it does is a race with the
  worker claiming the page, so the spec passes alone and times out under load with the
  save already made. That was `ai-wait.spec.ts`'s "flake" for two weeks (8 failures in 270
  loaded runs before, none in 270 after). `tests/unit/e2e-routes.test.ts` refuses a spec
  that routes without it.
- **A password is hashed once per password, not once per user**, and `loginAs` puts the
  cookie straight into the browser; `auth.spec.ts` still drives the real form.
- **A reload or `goto` right after a sheet closes waits on `sheetsClosed(page)`**, not on
  the dialog being gone: the sheet takes its history entry off by a `history.back()` a
  moment later, and a navigation started under that traverse is aborted
  (`net::ERR_ABORTED`) — under a loaded full suite, never alone.
- **A flaky test is worse than no test: fix the race, do not add a timeout.** The hook refuses
  an `it.only` in either suite (it exports `TEST_GATE`, read by `forbidOnly`/`allowOnly`).
- **A test's 5s covers every `await import(…)` / `vi.importActual(…)` inside its body.** A
  module that reaches the generated Prisma client costs ~1.7s cold on a laptop and ran past
  5s on Vercel's build machine, failing the production build on a test nobody had touched
  (`ai-readers.test.ts`, 2026-09-25). Import at file level, beside the `vi.mock`s — module
  collection is not timed.
- **A unit test cannot import a `.tsx`**: vitest here has no JSX transform and fails at
  import analysis. A constant a test needs to hold against something (an exit timer, a
  tier name) lives in a plain `.ts` module the component imports — `src/lib/motion.ts`.
- **Never pipe a suite whose exit code is the thing being asked about.** `npm run e2e |
  tail -30` reports `tail`'s status, so a run in which all 249 tests failed came back `0`.
  Redirect to a file and read `$?`, or read `${PIPESTATUS[0]}`.

**[`docs/design/testing.md`](docs/design/testing.md) has the reasoning, and the two races
that only showed once the files started running at the same time.**

## Deployment

Only `main` deploys — `vercel.json` disables every other branch. **There are no preview
deployments**, deliberately: they ran migrations against, and served from, the production
database.

Production: **https://home-app-three-virid.vercel.app**. Other Vercel addresses for this
project are frozen snapshots of one build and will show stale commits forever. The
deployed commit is shown on **Admin → System**.

**A migration's folder name is its order, and the newest ones here are dated ahead of the
clock** (`20261004200000_…` was already there at 17:00 on 2026-10-04), so `prisma migrate
dev --create-only` can name a new one so it sorts *before* migrations already applied.
Rename the folder so it sorts last before applying it.

**Writing one by hand**: run `prisma migrate diff --from-migrations prisma/migrations
--to-schema-datamodel prisma/schema.prisma --shadow-database-url <a throwaway db> --script`
*before* creating the new folder — an empty folder in `prisma/migrations` fails the diff
(P3015) — then make the folder and write the SQL (with the RLS line) into it. A partial
`migration.sql` applied by `migrate deploy` leaves the dev database marked failed (P3009):
`prisma migrate resolve --rolled-back <name>` clears it.

**Rewriting a migration that is not yet pushed but already applied locally** (dropping its
tables and its `_prisma_migrations` row, then regenerating it under the same name) leaves
the test templates (`homehub_test`, `homehub_e2e`) holding the old version: they know a
migration by name and never apply it again, and the integration suite fails with bare
`PrismaClientKnownRequestError`s on the new tables. Drop the template databases and the
suites rebuild them.

Migrations run inside the production build (`prisma migrate deploy`). A bad migration
therefore presents as a failed build, on a commit already on `main`, and there is no
rollback path.

`npm run db:check` closes the cheap half of that: it replays the migrations into a
throwaway `_shadow` database and fails if `prisma/schema.prisma` says anything they do
not. It runs in the pre-push hook, takes about two seconds, and catches a
schema edited without a migration — which the test suites only catch where a test
happens to touch the model. What it cannot catch is a migration that is valid against an
empty database and fails against a full one (a `NOT NULL` column on a populated table, a
unique index over values already duplicated); both suites migrate from empty, so one of
those still wants trying against a copy of production first.

## Observability

**Admin → System** (super admin) shows database health, the reminder job's recent runs,
content totals, how the stored bytes divide between the homes and between the kinds of
thing in them, the slowest queries of the last day, and how long each AI reader keeps a
household waiting — median and slowest over 30 days from `AiUsage.durationMs`, **split by
model**, so a model or effort change is judged by what it did to the wait. Calls that time
out never get a row, so the slowest real wait can be longer than shown. Home admins see
whether reminders are reaching their own household, and what their own home is storing.

**A model change is a price change too.** `PRICE_PER_MTOK_USD` in `src/lib/ai-usage.ts`
charges a model it has never heard of at the **dearest rate it knows** and logs
`ai_unpriced_model` (it used to charge zero, which quietly switched off the monthly
limit), so a new model wants its own row. `tests/unit/ai-readers.test.ts` fails if any reader sends an unpriced model, sends
`thinking` at all (Sonnet 5.5 answers `disabled` with a 400), or sends `effort` to Haiku 4.5
(a 400 there) — the recipe readers send `low`, the pantry and aisle sorters none.

The reminder job writes a row before it starts work, because a schedule that silently
stops looks exactly like a week with nothing due. `/api/health` gives an uptime monitor a
verdict anonymously, and the detail behind it to a caller presenting `CRON_SECRET`.

Request failures are logged as JSON lines via `src/instrumentation.ts`, not stored.
Queries over `SLOW_QUERY_MS` are recorded and pruned after a week.

## Traps worth knowing

- **Tailwind v4 writes movement as `translate`, `scale` and `rotate` — not `transform`.**
  So `scale-110` changes the `scale` property, and anything easing only `transform` eases
  nothing while looking entirely correct: `transition` and `transition-transform` name all
  four and are safe, but an arbitrary `transition-[…]` list, or a hand-written `transition`
  in `globals.css` such as the `press-*` tiers, has to name the property that actually changes.
- **A chip checkbox inside a sheet is pressed by its text in e2e, not `check({ force: true })`.**
  The input is `sr-only`, and inside a `Modal` still animating in Playwright calls it
  "outside of the viewport" even forced. `sheet.getByText(name, { exact: true }).click()`
  waits for the sheet and presses the chip a person would.
- **A dnd-kit `DragOverlay` inside a sheet is portalled to `<body>`.** It is
  `position: fixed`, and `Modal` animates with a `transform`, which makes a fixed child
  fixed to the sheet: the overlay is drawn off screen. Its size is the draggable node's, so
  the node is the row and the grip is `setActivatorNodeRef` (`nav-pins.tsx`).
- **`<Card className="p-0">` keeps its padding.** `Card` writes `p-5` itself and which of
  two padding utilities wins is the stylesheet's order, not the attribute's — a card of
  rows whose rows were meant to run edge to edge is `padded={false}`.
- **`e2e/theme.spec.ts`'s frame check reads every painted `nav` outside `main`** as the tab
  bar; a section pill is a `nav` inside `main` and is left out on purpose.
- **`divide-y` counts a `hidden` row.** Its rule goes under every child but the last in
  the DOM, so a search that hides the last row leaves a line under the last one showing.
  A card whose rows can be hidden draws the rule between visible siblings instead
  (`[&>:not([hidden])~:not([hidden])]:border-t`, as `/tasks` does).
- **Hydration has no DOM signal.** A widget's markup looks identical before and after
  React attaches listeners. Browser tests of interactive widgets must wait on something
  the widget itself emits — the drag tests wait on dnd-kit's announcements, and a context
  menu's trigger grows `data-ready` once it can actually open.
- **Prisma accepts a non-unique field in `where`** on `findUnique`, `update` and `delete`,
  returning null or `P2025` on mismatch. That is what makes `homeDb` work everywhere.
- **A required relation between two cascade-deleted models wants `NoAction`, not
  `Restrict`.** `RecipeCategoryLink.categoryId` is required, and deleting a home cascades
  to its recipes, its categories and the pairings between them in one statement. Postgres
  checks `Restrict` the instant the referenced row goes, so that ordering can fail;
  `NoAction` is checked once the statement is finished, by which point every side is gone.
  Both still refuse to delete a category that holds recipes, which is the point of having
  the constraint.
- **A picture is served, not embedded.** `/api/photos/<id>` checks the session and answers
  404 for another home's id. The response is `private, immutable` for a year, which is
  sound — replacing a picture writes a new row with a new id — but it means a browser can
  answer a repeat request out of its own cache, so a test about what the *server* will
  serve has to ask with `cache: "no-store"`.
- **`prisma generate` runs first in `npm run build`**, because Vercel restores
  `node_modules` from the previous deployment's cache and skips the install scripts, so
  without it the build compiles against the *previous* commit's client. It was found when
  the build still ran the unit tests (`home-scoping.test.ts` walks `Prisma.dmmf`), and
  failed on a model sitting right there in `schema.prisma`; the build no longer runs
  tests, but the stale client would now fail `next build` instead, or worse, not fail.
- **Android draws the installed app's icon in a circle**, and an icon marked only `any`
  is shrunk onto a white disc — a white ring round it on the home screen. The manifest's
  `maskable` PNGs (`public/icon-maskable-*.png`, full-bleed, mark inside the middle 80%)
  are rendered from `public/icon-maskable.svg`; there is no PIL or ImageMagick in the
  container, so `node scripts/render-icons.mjs` draws them in Playwright — and with them
  `badge.png` (the mark alone, white) and `src/app/favicon.ico`, all from the two SVGs.
  The mark is a roof over a pot holding a tick (home, recipes, lists), cream on
  `#2f2a3a`. `tests/unit/app-icon.test.ts` holds the manifest to it. An already-installed app keeps its old icon until it is reinstalled or Chrome
  refreshes the WebAPK, which can take days.
- **A push subscription goes missing on its own, mostly on an iPhone**: iOS drops a
  home-screen app's subscription without telling it, and `sendPushToUsers` deletes one a
  push service answers 410 for while the browser still holds it. So `readPushState`
  (`src/lib/push-client.ts`) heals once per page load, from `OfflineSupport`. It sends
  the browser's subscription back to the server, and subscribes again without asking
  where the permission is still granted. The "turn on" offer is shown only when that
  fails. The push handler in `sw.js` must reach `showNotification` whatever happens: iOS
  counts a push that shows nothing and takes the subscription away after a few.
- **A function passed to Playwright's `addInitScript` from a script run with `tsx` breaks
  in the page** with `__name is not defined`, because esbuild wraps named functions in a
  helper the page does not have. Pass the init script as a string.
- **`vercel.json` is schema-validated.** An unknown key can fail the deploy; keep
  explanations in the README.
- **On Windows, `npx.cmd` cannot be spawned without a shell.** Invoke a CLI's entry point
  with `node` instead (see `tests/setup/global.ts`).
- **`npm audit` reports build-time-only advisories** in Prisma's CLI and Next's PostCSS.
  `audit fix --force` downgrades Prisma and breaks the build. Leave them.

## Working style

Open a branch, keep `npm run verify` green, and open a PR rather than pushing to `main`.
**Do not run `npx prettier --write`**: the repo has no Prettier config and is not
formatted by it, so it rewraps every file it is pointed at to 80 columns. ESLint is the
formatter check that runs.
Explain in the PR what changed and why, and flag anything you decided rather than knew.

### Show the change on screen first, before finishing it

**Anything a person will see is shown to the user as a screenshot as early as it can be
drawn** — the first rough version, before the tests, the edge cases, the copy in both
languages and `npm run verify`. The user iterates on what they can see; a change built out
completely before anybody looked at it is a change that gets built twice when the first
look says "not like that".

- **The first screenshot goes out as soon as the change renders at all**, even with
  placeholder data or a hard-coded string. Then a new one after each round of feedback,
  and a final one of the finished state before the PR.
- **At a phone's width, 390×844**, because that is where this app is used and where layout
  goes wrong. Add a desktop shot only where the change looks different there. A home with
  a Danish language is worth a second shot whenever the change has words in it — Danish is
  longer and is what truncates.
- **Sent with `SendUserFile`** (the cloud session's way to put an image in front of the
  user), with a one-line caption saying what to look at. Say what is not built yet, so the
  rough edges are not taken for the design.
- **Ask, then wait for the answer** before building the rest, whenever the screenshot
  settles a choice (a layout, a placement, which of two variants). Where it settles
  nothing, carry on and let the user interrupt.
- **A dev server started before a `prisma generate` keeps the old client** and answers
  every page with the global error screen ("Unknown field" in its log) once a new column
  is selected. Restart it (`pkill -f "[n]ext dev"`) after any schema change.
- **The route to a screenshot is `npm run dev` (in the background), `npm run db:demo`,
  then `npm run screenshot -- /path`** — see the Commands section. A Danish shot is
  `--home da`, an empty state `--home empty`.
- **An animation is screenshotted slowed down, not raced.** A dev page is still compiling
  for the first few hundred ms, so a 0.6s animation is usually over before the first
  frame is taken. `npm run screenshot -- /path --slow 0.1 --wait 2000` does it (CDP's
  `Animation.setPlaybackRate` before navigating); take frames seconds apart, each with its
  own `--out`, since a second run overwrites the first's file.
- A change with nothing to see (a migration, a lib function, a test) has nothing to show,
  and this rule does not ask for a screenshot of a terminal.

### Every session leaves a note behind

A change here goes idea → branch → `npm run verify` → PR → merge → production, usually in
one sitting. Git records what was built. Nothing records **where the time actually went**,
which is the only half that can be made faster — the diff is identical whether the colour
was found in one file or in four, so twenty minutes spent working out which file owned it
leaves no trace at all and nobody ever fixes it.

So every session that changed anything writes one file into `docs/sessions/`, named
`YYYY-MM-DD-slug.md`, from `docs/sessions/TEMPLATE.md`. **One file per session, never one
growing log**: two sessions on two branches collide on the same lines every time, and a log
that cannot be written from two branches at once is a log that stops being written.

It is committed **with** the work it describes, not afterwards, and that is what makes it
honest — a note written a week later is a note about what the diff says, which is the half
that was already recorded. It costs nothing to push either: `docs/` is outside the pre-push
hook's `CODE_PATHS`, so a session note on its own skips the integration and browser suites.

**The line that earns the whole file is "what should have been quicker".** Everything above
it is context for it. A session that answers "nothing" has written a diary entry; the
question the file is asking is what somebody reading five of these in a row would fix first,
and an entry naming no cost contributes nothing to that.

**A gap in this file is a finding, not an excuse.** The commonest reason a session is slow
is that something it needed to know about this codebase was not written down — which is
exactly what the rest of CLAUDE.md is for. So the note names the gap and the same PR closes
it wherever the answer is now known. That is the difference between a log that compounds and
one that merely accumulates: the next session reads the convention instead of rediscovering
it. When the same gap turns up three times it has stopped being a note, and wants a
convention here or a check that enforces it.

`scripts/session-summary.mjs` is the pair of hooks behind it, wired up in
`.claude/settings.json`: **SessionStart** writes down the commit the session opened on and
**Stop** compares against it. What counts as this session's work is measured from that
commit and not from `main` — a checkout whose `origin/main` is a hundred commits stale is
every shallow clone and every fresh container, and a hook that reports a hundred files is a
hook nobody reads. It asks **once**: `stop_hook_active` ends it, because a hook that cannot
be got past is a hook somebody switches off, and then nothing is logged at all.
