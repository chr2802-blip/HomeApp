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
import { homeStreak, streakLine } from "@/lib/streak";
import { dayWorkload } from "@/lib/day-work";
import { DayRing } from "@/components/day-ring";
import { Collapsible } from "@/components/collapsible";
import { tonightsDinner } from "@/lib/recipe-suggestion";
import { endOfDayInZone, formatInZone, readDayInZone, todayInZone, weekDays } from "@/lib/time";
import { sayIn } from "@/lib/copy/say";
import { DASHBOARD } from "@/lib/copy/dashboard";
import type { ModuleKey } from "@/lib/modules";
import { DATE } from "@/lib/copy/dates";
import { CreateMenu } from "@/components/create-button";
import { ComingUpMeals, type MealDay } from "@/components/coming-up-meals";
import { HomeBanner } from "@/components/home-banner";
import { DashboardTiles, type TileList, type TileView } from "@/components/dashboard-tiles";
import { readTiles, tileListId } from "@/lib/dashboard-tiles";
import { ownDb } from "@/lib/own-db";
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
import { holidayOf, spreadAfterHoliday } from "@/lib/holiday";
import { HolidayCard } from "@/components/holiday-card";
import { canAdministerCurrentHome } from "@/lib/access";
import { HOLIDAY } from "@/lib/copy/holiday";

/** How far back the tiles look for the last sleep or feed; past this they just offer to start. */
const BABY_LOOKBACK_MS = 3 * 24 * 3600_000;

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

  // What the home has switched off is not asked for, and so draws nothing below.
  const has = (key: ModuleKey) => user.modules.includes(key);
  const [dueOrAway, open, day, streak, dinner, plans, allLists, baby, holiday] = await Promise.all([
    !has("tasks") ? [] : db.task.findMany({
      // A one-off already done is not due, however long its date has been in the past.
      where: { nextDueAt: { lte: endOfToday }, ...UNFINISHED },
      orderBy: { nextDueAt: "asc" },
      include: { assignee: { select: { name: true, photoId: true } } },
    }),
    // How much is left on each list, for a list tile.
    openItemCounts(user.homeId),
    // Both sides of today's work, and which side a task falls on — see lib/day-work.
    dayWorkload(user.homeId, now),
    homeStreak(user.homeId),
    has("food") ? tonightsDinner(user.homeId, user.homeLanguage) : null,
    !has("food") ? [] : db.mealPlan.findMany({
      where: { date: { in: ahead } },
      select: { date: true, leftoverOf: true, recipe: { select: { id: true, title: true, photoId: true } } },
    }),
    // Every list, for the tiles: a list can be one, and the chooser offers them all.
    !has("lists") ? [] : db.list.findMany({ orderBy: { title: "asc" }, select: { id: true, title: true, emoji: true, _count: { select: { items: true } } } }),
    // The baby, anything of its running, and the last few days of timers — for the sleep
    // and feed tiles, which say how long since the last one when nothing runs.
    !has("baby") ? null : db.baby.findFirst({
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
    has("tasks") ? holidayOf(user.homeId, today) : null,
  ]);

  // On holiday nothing is due here: the jobs wait on /tasks, and the ring would only be
  // a fraction of work nobody is home to do (`src/lib/holiday.ts`).
  const away = holiday?.kind === "away";
  const dueTasks = away ? [] : dueOrAway;
  // Just home: the jobs that fell due meanwhile, offered spread over the week. Asked of
  // every unfinished task only then, since the spread counts what the week already holds.
  const spreads =
    holiday?.kind === "back"
      ? spreadAfterHoliday(
          (
            await db.task.findMany({
              where: UNFINISHED,
              select: { id: true, title: true, intervalDays: true, nextDueAt: true, assigneeId: true },
            })
          ).map((task) => ({ ...task, dueDay: formatInZone(task.nextDueAt, "yyyy-MM-dd") })),
          today,
        )
      : [];

  /*
   * An unassigned task belongs to the whole household, so it is one of yours too — the
   * split is "is this mine to do" and not "does this have a name on it". Both sides come
   * out of the one query above and are separated here: a household's tasks due in the
   * next few days are few enough that a second round trip would buy nothing.
   */
  const mine = dueTasks.filter((task) => !task.assigneeId || task.assigneeId === user.id);
  const theirs = dueTasks.filter((task) => task.assigneeId && task.assigneeId !== user.id);

  const tiles = readTiles(user.dashboardTiles, new Set(allLists.map((list) => list.id)), user.modules);
  const planDays = weekDays(today);
  const plannedDays = tiles.includes("plan") ? await db.mealPlan.count({ where: { date: { in: planDays } } }) : 0;
  // Knitting is the person's own, whichever home is on screen — asked only when a tile shows it.
  const knitCounter = tiles.includes("knit")
    ? await ownDb(user.id).knitCounter.findFirst({
        where: { project: { finishedOn: null } },
        orderBy: { updatedAt: "desc" },
        select: { id: true, name: true, count: true, target: true, project: { select: { id: true, name: true } } },
      })
    : null;
  const knitProject =
    knitCounter?.project ??
    (tiles.includes("knit")
      ? await ownDb(user.id).knitProject.findFirst({
          where: { finishedOn: null },
          orderBy: { updatedAt: "desc" },
          select: { id: true, name: true },
        })
      : null);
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
    } else if (choice === "recipe" || choice === "random" || choice === "cook" || choice === "task") tileViews[choice] = { kind: choice };
    else if (choice === "plan") tileViews[choice] = { kind: "plan", planned: plannedDays, days: planDays.length };
    else if (choice === "knit")
      tileViews[choice] = {
        kind: "knit",
        project: knitProject,
        counter: knitCounter
          ? { id: knitCounter.id, name: knitCounter.name, count: knitCounter.count, target: knitCounter.target }
          : null,
      };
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
  const mealDays: MealDay[] = ahead.map((day) => {
    const plan = planned.get(day);
    return {
      day,
      kind: plan?.recipe ? "recipe" : plan?.leftoverOf ? "leftovers" : plan ? "out" : "none",
      title: plan?.recipe?.title ?? null,
      recipeId: plan?.recipe?.id ?? null,
      photoId: plan?.recipe?.photoId ?? null,
      face: plan?.recipe ? faceOf({ emoji: null, title: plan.recipe.title }) : null,
    };
  });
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
              {away
                ? say(HOLIDAY.awayLine, { day: readDayInZone(holiday.homeAgainOn, DATE.weekdayDayMonth, user.homeLanguage) })
                : memory
                ? memoryLine(memory, today, user.homeLanguage)
                : has("lists") && streak.weeks > 0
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
          {has("tasks") && !away && <DayRing day={day} homeId={user.homeId} today={today} language={user.homeLanguage} />}
        </header>

        <DashboardTiles tiles={tiles} views={tileViews} lists={tileLists} drawnAt={now.getTime()} />
      </HomeBanner>

      <NotificationSetup />

      {/*
        Everything that is today's business in one card: the dinner, then what is due for
        you, then — folded, with its count — what is due for somebody else. A group is
        drawn only when there is something in it; a heading whose body is always
        "nothing due" teaches nobody anything. Nothing of it in a home with neither the
        tasks nor the food switched on.
      */}
      {(has("tasks") || has("food")) && <section className="mt-4">
        <h2 className="mb-2 text-sm font-semibold text-slate-500 uppercase">
          {say(DASHBOARD.today)}
        </h2>
        {holiday?.kind === "back" && (
          <HolidayCard
            holiday={holiday}
            spreads={spreads}
            canEnd={canAdministerCurrentHome(user)}
            language={user.homeLanguage}
          />
        )}
        {/* A day whose jobs were all done is a different sentence from a day that had
            none: the first is the household's doing, and worth saying — dinner or not. */}
        {has("tasks") && !away && dueTasks.length === 0 && day.done > 0 && (
          <p className="mb-2 flex items-center gap-2 text-sm font-medium text-[var(--accent-text)]">
            <span aria-hidden="true">🎉</span>
            {say(DASHBOARD.todayAllDone)}
          </p>
        )}
        {!dinner && dueTasks.length === 0 ? (
          // Away with no dinner planned, the holiday itself is what today holds: the same
          // card as on /tasks, so "We are home" is a press away from the front page too.
          away ? (
            <HolidayCard
              holiday={holiday}
              spreads={spreads}
              canEnd={canAdministerCurrentHome(user)}
              language={user.homeLanguage}
            />
          ) : has("tasks") && day.done > 0 ? null : (
            <p className="text-sm text-slate-500">{say(DASHBOARD.nothingToday)}</p>
          )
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
      </section>}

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
          <ComingUpMeals days={mealDays} language={user.homeLanguage} />
        </section>
      )}

    </>
  );
}
