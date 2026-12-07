import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { homeDb } from "@/lib/home-db";
import { openItemCounts } from "@/lib/list-counts";
import { ButtonLink, Card, EmptyState, PageHeader } from "@/components/ui";
import { completeTask } from "@/app/actions/tasks";
import { TaskDoneButton } from "@/components/task-done-button";
import { NotificationSetup } from "@/components/notification-setup";
import type { HomeLanguage } from "@prisma/client";
import { UNFINISHED } from "@/lib/tasks";
import { TaskRow, type TaskSummary } from "@/components/task-row";
import { PhotoThumb } from "@/components/photo";
import { faceOf } from "@/lib/emoji";
import { dayLine, greeting } from "@/lib/greeting";
import { DinnerRow } from "@/components/suggested-recipe";
import { ProgressBar } from "@/components/progress-bar";
import { homeStreak, streakLine } from "@/lib/streak";
import { dayWorkload } from "@/lib/day-work";
import { DayRing } from "@/components/day-ring";
import { Collapsible } from "@/components/collapsible";
import { tonightsDinner } from "@/lib/recipe-suggestion";
import { endOfDayInZone, readDayInZone, todayInZone, weekDays } from "@/lib/time";
import { sayIn } from "@/lib/copy/say";
import { DASHBOARD } from "@/lib/copy/dashboard";
import { APP } from "@/lib/copy/app";
import { DATE } from "@/lib/copy/dates";
import { MEALS } from "@/lib/copy/meals";
import { CreateMenu } from "@/components/create-button";
import { HomeBanner } from "@/components/home-banner";
import { DashboardTiles, type TileList, type TileView } from "@/components/dashboard-tiles";
import { readTiles, tileListId } from "@/lib/dashboard-tiles";
import {
  feedMethodOf,
  lastBreastSide,
  lastFeed,
  readBabyDetails,
  resumableFeed,
  resumableSleep,
  sleepState,
  type BreastDetails,
} from "@/lib/baby";
import { MEMORY_YEARS, memoryLine, yearsAgoDays } from "@/lib/baby-milestones";

/** How far back the tiles look for the last sleep or feed; past this they just offer to start. */
const BABY_LOOKBACK_MS = 3 * 24 * 3600_000;

/**
 * How many lists the dashboard draws before it stops and offers the rest.
 *
 * Four is two rows of the two-column tiles, and it is the last block on a page whose
 * first screen is the page — a fifth and a sixth are below the fold either way, where the Lists tab reaches them in one press and this does not. The
 * favourites a household actually keeps are few enough that this rarely bites; what it
 * stops is the home with a dozen lists pushing everything else off the screen.
 */
const DASHBOARD_LISTS = 4;

/**
 * What a list card says about a list: how much of it is still to do.
 *
 * Only the open items are counted. A shopping list keeps everything ticked off as next
 * week's vocabulary, so the total climbs for ever and says the same thing about a list
 * that is finished as about one nobody has started. The total is still fetched, but
 * only to tell an empty list from a finished one — "All done" on a list that has never
 * had anything on it would be a lie told cheerfully.
 *
 * The open half is not here: it is counted for the whole home in one query by
 * `openItemCounts`, because a relation can only be counted one way per query and this
 * one is already carrying the total.
 */
const LIST_COUNTS = { _count: { select: { items: true } } } as const;

function itemsLine(total: number, open: number, language: HomeLanguage) {
  const say = sayIn(language);
  if (total === 0) return say(DASHBOARD.nothingOnItYet);
  if (open === 0) return say(DASHBOARD.allDone);
  return say(APP.addToList.open, { count: open });
}

/**
 * One due task, as a row of the "Today" card — the same `TaskRow` as `/tasks`, so
 * pressing it opens the task's own page. The "Done" button is on every row, in both
 * groups: naming somebody decides who is reminded, not who is allowed to do the job.
 *
 * **One row, not a card of two.** Each task used to be a card of its own — the name on
 * one row, a due badge and Done on the next — which on a phone was about a hundred
 * pixels a task, so three of them pushed the dinner and the lists off the first screen.
 *
 * Done is the only thing beside it. "Not today" lives on the task's own page, one press
 * away: three dots on every row of the first screen were furniture next to the press the
 * row is for.
 */
function DueTask({
  task,
  now,
  language,
  showWho = false,
}: {
  task: TaskSummary;
  now: Date;
  language: HomeLanguage;
  /** Only in "due for someone else": on your own jobs it would be your own face on
   *  every row, saying nothing the heading did not. */
  showWho?: boolean;
}) {
  const say = sayIn(language);
  return (
    <TaskRow
      task={task}
      now={now}
      language={language}
      showWho={showWho}
      trailing={
        // The same press as the one on the tasks page, drawn by the same component so
        // the tick rises out of it in both places.
        <TaskDoneButton taskId={task.id} action={completeTask} label={say(DASHBOARD.done)} />
      }
    />
  );
}

export default async function DashboardPage() {
  const user = await requireUser();
  const say = sayIn(user.homeLanguage);

  if (!user.homeId) {
    return (
      <>
        <PageHeader title={say(DASHBOARD.noHomeSelected)} description={say(DASHBOARD.pickAHome)} />
        <EmptyState>
          <p>{say(DASHBOARD.notInAHome)}</p>
          <ButtonLink href="/homes" className="mt-4">
            {say(DASHBOARD.goToYourHomes)}
          </ButtonLink>
        </EmptyState>
      </>
    );
  }

  const now = new Date();
  // Only what is due today or already overdue: the dashboard is what needs attention
  // now, and next week's jobs are on /tasks. Today ends on the household's clock.
  const endOfToday = endOfDayInZone(now);

  const db = homeDb(user.homeId);
  const today = todayInZone(now);
  // The six days after today — tonight is already the dinner row in "Today".
  const ahead = weekDays(today).slice(1);

  const [dueTasks, favorites, recent, open, day, streak, dinner, plans, allLists, baby] = await Promise.all([
    db.task.findMany({
      // A one-off already done is not due, however long its date has been in the past.
      where: { nextDueAt: { lte: endOfToday }, ...UNFINISHED },
      orderBy: { nextDueAt: "asc" },
      include: { assignee: { select: { name: true, photoId: true } } },
    }),
    // The caller's own stars. Favourites are personal, so two people in one home see
    // different lists here.
    db.list.findMany({
      where: { favorites: { some: { userId: user.id } } },
      orderBy: { title: "asc" },
      include: LIST_COUNTS,
    }),
    db.list.findMany({
      orderBy: { createdAt: "desc" },
      // One more than the dashboard draws, which is how it knows to offer the rest
      // without counting every list in the home to find out.
      take: DASHBOARD_LISTS + 1,
      include: LIST_COUNTS,
    }),
    // How much is left on each of them. Counted for every list in the home rather than
    // for the four drawn, because which four those are is decided below — after the
    // favourites have been compared against the recent ones.
    openItemCounts(user.homeId),
    // Both sides of today's work, and which side a task falls on — see lib/day-work.
    dayWorkload(user.homeId, now),
    homeStreak(user.homeId),
    tonightsDinner(user.homeId, user.homeLanguage),
    db.mealPlan.findMany({
      where: { date: { in: ahead } },
      select: { date: true, leftoverOf: true, recipe: { select: { title: true } } },
    }),
    // Every list, for the tiles: a list can be one, and the chooser offers them all.
    db.list.findMany({ orderBy: { title: "asc" }, select: { id: true, title: true, emoji: true, _count: { select: { items: true } } } }),
    // The baby, anything of its running, and the last few days of timers — for the sleep
    // and feed tiles, which say how long since the last one when nothing runs.
    db.baby.findFirst({
      orderBy: { createdAt: "asc" },
      select: {
        trackSleep: true,
        trackBreast: true,
        // "A year ago today": a milestone on this date in an earlier year, the latest
        // year first — drawn under the greeting that whole day (`memoryLine`).
        milestones: {
          where: { date: { in: yearsAgoDays(today, MEMORY_YEARS).map((ago) => ago.day) } },
          orderBy: [{ date: "desc" }, { createdAt: "asc" }],
          take: 1,
          select: { title: true, date: true },
        },
        events: {
          where: {
            kind: { in: ["SLEEP", "FEED"] },
            OR: [{ endedAt: null }, { startedAt: { gte: new Date(Date.now() - BABY_LOOKBACK_MS) } }],
          },
          orderBy: { startedAt: "desc" },
          select: { id: true, kind: true, startedAt: true, endedAt: true, details: true },
        },
      },
    }),
  ]);

  /*
   * An unassigned task belongs to the whole household, so it is one of yours too — the
   * split is "is this mine to do" and not "does this have a name on it". Both sides come
   * out of the one query above and are separated here: a household's tasks due in the
   * next few days are few enough that a second round trip would buy nothing.
   */
  const mine = dueTasks.filter((task) => !task.assigneeId || task.assigneeId === user.id);
  const theirs = dueTasks.filter((task) => task.assigneeId && task.assigneeId !== user.id);

  // Favourites replace the recent lists once there are any. Before that the recent ones
  // stay, with a line saying how to change it: a dashboard that shows nothing until you
  // have learnt about a feature teaches nobody anything.
  const starred = favorites.length > 0;
  const all = starred ? favorites : recent;
  const lists = all.slice(0, DASHBOARD_LISTS);
  const more = all.length > lists.length;

  const tiles = readTiles(user.dashboardTiles, new Set(allLists.map((list) => list.id)));
  const babyEvents = baby?.events ?? [];
  const memory = baby?.milestones[0] ?? null;
  const runningSleep = babyEvents.find((event) => event.kind === "SLEEP" && !event.endedAt);
  const runningFeed = babyEvents.find(
    (event) => event.kind === "FEED" && !event.endedAt && readBabyDetails("FEED", event.details).details.method === "BREAST",
  );
  const sleepNow = sleepState(babyEvents, new Date());
  const breastFeeds = babyEvents.filter((event) => feedMethodOf(event) === "BREAST");
  const lastBreast = lastFeed(breastFeeds, new Date());
  const feedDetails = runningFeed ? (readBabyDetails("FEED", runningFeed.details).details as BreastDetails) : null;
  // A sleep or feed stopped a moment ago, which the tile offers to carry on as `/baby` does.
  const wakeful = runningSleep ? null : resumableSleep(babyEvents, new Date());
  const pausedFeed = runningFeed ? null : resumableFeed(babyEvents, new Date());
  const pausedFeedDetails = pausedFeed ? (readBabyDetails("FEED", pausedFeed.details).details as BreastDetails) : null;
  const tileViews: Record<string, TileView> = {};
  for (const choice of tiles) {
    if (!choice) continue;
    const listId = tileListId(choice);
    if (listId) {
      const list = allLists.find((l) => l.id === listId)!;
      tileViews[choice] = { kind: "list", id: list.id, title: list.title, face: faceOf(list), open: open.get(list.id) ?? 0, total: list._count.items };
    } else if (choice === "recipe") tileViews[choice] = { kind: "recipe" };
    else if (choice === "sleep")
      tileViews[choice] = {
        kind: "sleep",
        baby: !!baby?.trackSleep,
        id: runningSleep?.id ?? null,
        since: runningSleep?.startedAt.toISOString() ?? null,
        awake: runningSleep ? readBabyDetails("SLEEP", runningSleep.details).details.awake : 0,
        pausedAt: runningSleep ? readBabyDetails("SLEEP", runningSleep.details).details.pausedAt : null,
        awakeSince: sleepNow && !sleepNow.asleep ? sleepNow.since.toISOString() : null,
        resumable: wakeful?.endedAt
          ? {
              id: wakeful.id,
              startedAt: wakeful.startedAt.toISOString(),
              endedAt: wakeful.endedAt.toISOString(),
              awake: readBabyDetails("SLEEP", wakeful.details).details.awake,
            }
          : null,
      };
    else if (choice === "feed")
      tileViews[choice] = {
        kind: "feed",
        baby: !!baby?.trackBreast,
        id: runningFeed?.id ?? null,
        fed: feedDetails ? feedDetails.left + feedDetails.right : 0,
        runningSince: feedDetails?.runningSince ?? null,
        side: feedDetails?.running ?? null,
        lastAt: lastBreast && !lastBreast.running ? lastBreast.at.toISOString() : null,
        lastSide: lastBreastSide(breastFeeds),
        resumable:
          pausedFeed?.endedAt && pausedFeedDetails
            ? { id: pausedFeed.id, endedAt: pausedFeed.endedAt.toISOString(), fed: pausedFeedDetails.left + pausedFeedDetails.right }
            : null,
      };
  }
  const tileLists: TileList[] = allLists.map((list) => ({ id: list.id, title: list.title, face: faceOf(list) }));
  const planned = new Map(plans.map((plan) => [plan.date, plan]));
  const firstName = user.name.split(" ")[0]!;

  return (
    <>
      {/* The dashboard makes nothing itself, so its "+" offers what the other pages make
          and opens that page's own sheet there. */}
      <CreateMenu />
      <HomeBanner>
        {/*
          The home's picture, the date, the greeting and the day's ring, in the space a greeting
          alone used to take. The picture used to open the page as a banner across the
          full width; as a square beside the greeting it still says whose home this is
          and costs no height, which is what lets everything below fit on one screen.
          Only when the household has put one up — a placeholder glyph here would be
          decoration on the one screen that has no room for it.
        */}
        <header className="mb-3 flex items-center gap-4">
          {user.homePhotoId && (
            <PhotoThumb
              photoId={user.homePhotoId}
              alt={user.homeName ?? say(DASHBOARD.thisHome)}
              className="h-16 w-16"
            />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold tracking-wide text-[var(--accent)] uppercase">
              {readDayInZone(today, DATE.weekdayDayMonth, user.homeLanguage)}
            </p>
            <h1 className="mt-0.5 text-2xl">{greeting(firstName, now, user.homeLanguage)}</h1>
            {/* One line under the greeting, never two — the header shares its height with
                the day's ring, and a second line is height the first screen needs. A
                baby's milestone on this date in an earlier year wins the whole day (it
                comes once a year); then a streak running; otherwise the day in words. */}
            <p className="mt-1 text-xs text-slate-500">
              {memory
                ? memoryLine(memory, today, user.homeLanguage)
                : streak.weeks > 0
                ? streakLine(streak, user.homeLanguage)
                : dayLine(
                    {
                      dish: dinner?.suggestable ? dinner.title : null,
                      dueCount: mine.length,
                      seasonal: user.homeSeasonal,
                    },
                    now,
                    user.homeLanguage,
                  )}
            </p>
          </div>
          <DayRing day={day} homeId={user.homeId} today={today} language={user.homeLanguage} />
        </header>

        <DashboardTiles tiles={tiles} views={tileViews} lists={tileLists} drawnAt={now.getTime()} />
      </HomeBanner>

      <NotificationSetup />

      {/*
        Everything that is today's business in one card: the dinner, then what is due for
        you, then — folded, with its count — what is due for somebody else. A group is
        drawn only when there is something in it; a heading whose body is always
        "nothing due" teaches nobody anything.
      */}
      <section className="mt-4">
        <h2 className="mb-2 text-sm font-semibold text-slate-500 uppercase">
          {say(DASHBOARD.today)}
        </h2>
        {/* A day whose jobs were all done is a different sentence from a day that had
            none: the first is the household's doing, and worth saying — dinner or not. */}
        {dueTasks.length === 0 && day.done > 0 && (
          <p className="mb-2 flex items-center gap-2 text-sm font-medium text-[var(--accent-text)]">
            <span aria-hidden="true">🎉</span>
            {say(DASHBOARD.todayAllDone)}
          </p>
        )}
        {!dinner && dueTasks.length === 0 ? (
          day.done > 0 ? null : <p className="text-sm text-slate-500">{say(DASHBOARD.nothingToday)}</p>
        ) : (
          <Card padded={false} className="divide-y divide-slate-100">
            {dinner && <DinnerRow dinner={dinner} language={user.homeLanguage} />}

            {mine.length > 0 && (
              <section>
                <h3 className="px-3 pt-2.5 text-[11px] font-semibold text-slate-400 uppercase">
                  {say(DASHBOARD.dueForYou)}
                </h3>
                <div className="divide-y divide-slate-100">
                  {mine.map((task) => (
                    <DueTask key={task.id} task={task} now={now} language={user.homeLanguage} />
                  ))}
                </div>
              </section>
            )}

            {/* Information rather than a job, so folded away; the count is on the
                heading, because a heading hiding an unknown quantity is one nobody
                opens. */}
            {theirs.length > 0 && (
              <section>
                <Collapsible
                  summary={say(DASHBOARD.dueForSomeoneElse, { count: theirs.length })}
                  headingClassName="px-3 py-2.5 text-xs font-medium text-slate-500"
                  triggerClassName="hover:text-slate-700"
                  panelClassName="divide-y divide-slate-100 border-t border-slate-100"
                >
                  {theirs.map((task) => (
                    <DueTask key={task.id} task={task} now={now} language={user.homeLanguage} showWho />
                  ))}
                </Collapsible>
              </section>
            )}
          </Card>
        )}
      </section>

      {/*
        The rest of the week's dinners, so "what are we eating on Thursday" and "do we
        need to shop for it" are answered here rather than one tab away. Only when
        anything ahead is planned: a strip of six empty days is a to-do list the
        household never asked for.
      */}
      {plans.length > 0 && (
        <section className="mt-4">
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-500 uppercase">
              {say(DASHBOARD.comingUp)}
            </h2>
            <Link href="/meals" className="press-text tap-inline text-xs font-medium text-slate-900 underline">
              {say(DASHBOARD.mealPlan)}
            </Link>
          </div>
          {/* Scrolls sideways out to the screen's edges rather than squeezing six days
              into one row, where every title would be two letters wide. */}
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {ahead.map((day) => {
              const plan = planned.get(day);
              const what = plan?.recipe
                ? plan.recipe.title
                : plan?.leftoverOf
                  ? say(MEALS.leftovers)
                  : plan
                    ? say(MEALS.eatingOut)
                    : say(MEALS.nothingPlanned);
              return (
                <Link
                  key={day}
                  href="/meals"
                  className="press-card relative w-[84px] shrink-0 rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-center"
                >
                  <p className="text-[11px] font-semibold text-slate-400 uppercase">
                    {readDayInZone(day, DATE.weekdayShort, user.homeLanguage)}
                  </p>
                  <p
                    className={`mt-1 line-clamp-2 text-xs leading-tight ${plan ? "text-slate-800" : "text-slate-300"}`}
                  >
                    {what}
                  </p>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <section className="mt-4">
        {/* The heading and the way out of it on one row: the link only appears when
            there is something it would show that this section does not. */}
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-500 uppercase">
            {starred ? say(DASHBOARD.favouriteLists) : say(DASHBOARD.recentLists)}
          </h2>
          {more && (
            <Link href="/lists" className="press-text tap-inline text-xs font-medium text-slate-900 underline">
              {say(DASHBOARD.seeAll)}
            </Link>
          )}
        </div>
        {lists.length === 0 ? (
          <EmptyState icon="📝">
            {say(DASHBOARD.noListsYet)}{" "}
            <Link href="/lists" className="press-text tap-inline font-medium text-slate-900 underline">
              {say(DASHBOARD.createOne)}
            </Link>
          </EmptyState>
        ) : (
          // Two to a row at every width: a list tile is a name and a count, and a
          // full-width card with a picture was twice the height for the same two lines.
          <div className="grid grid-cols-2 gap-2">
            {lists.map((list) => {
              const total = list._count.items;
              const stillOpen = open.get(list.id) ?? 0;

              return (
                <Link
                  key={list.id}
                  href={`/lists/${list.id}`}
                  className="press-card relative block rounded-2xl"
                >
                  <Card
                    padded={false}
                    className="relative overflow-hidden px-3 pt-2.5 pb-3.5 transition hover:border-slate-400"
                  >
                    <p className="truncate text-sm font-medium">
                      {faceOf(list) && (
                        <span aria-hidden="true" className="mr-1.5">
                          {faceOf(list)}
                        </span>
                      )}
                      {list.title}
                    </p>
                    <p className="text-xs text-slate-500">
                      {itemsLine(total, stillOpen, user.homeLanguage)}
                    </p>
                    {/* The same edge the lists page draws, and only where there is
                        something to be a proportion of — a list with nothing on it is
                        not done. */}
                    {total > 0 && <ProgressBar edge done={total - stillOpen} total={total} />}
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
        {!starred && lists.length > 0 && (
          <p className="mt-3 text-xs text-slate-500">
            {say(DASHBOARD.starAListOn)}{" "}
            <Link href="/lists" className="press-text tap-inline font-medium text-slate-900 underline">
              {say(DASHBOARD.listsPage)}
            </Link>{" "}
            {say(DASHBOARD.toKeepItHereInstead)}
          </p>
        )}
      </section>
    </>
  );
}
