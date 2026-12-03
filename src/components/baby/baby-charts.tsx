import type { HomeLanguage } from "@prisma/client";
import { sayIn } from "@/lib/copy/say";
import { BABY, CHART_TIP } from "@/lib/copy/baby";
import { babyColor } from "@/lib/baby-colors";
import { readDayInZone } from "@/lib/time";
import { durationWords } from "@/lib/baby-words";
import { ChartZoom } from "./chart-zoom";
import {
  clockOf,
  TREND_NIGHTS,
  trendDirection,
  type DayChart,
  type DayTrendPoint,
  type DayTrendValues,
  type PeriodSummary,
  type TrendDirection,
  type SleepTimesPoint,
} from "@/lib/baby-charts";

/**
 * The baby log's charts, drawn as plain positioned blocks rather than with a chart
 * library: every one of them is marks on a 24-hour line or a bar of a height, which is a
 * few lines of CSS, where a library would be tens of kilobytes and a second idea of the
 * app's colours. The marks are `aria-hidden`; the numbers at the top of the page and each
 * figure's label say the same in words.
 *
 * No `"use client"`: drawn from the server page only, so it is handed the language.
 */

const pct = (hours: number) => `${(hours / 24) * 100}%`;

function Axis({ dense }: { dense: boolean }) {
  return (
    <div aria-hidden="true" className={`mt-1 flex ${dense ? "ml-15" : "ml-11"} justify-between text-[10px] text-slate-500`}>
      <span>00</span>
      <span>06</span>
      <span>12</span>
      <span>18</span>
      <span>24</span>
    </div>
  );
}

function DayLabel({ day, language, dense }: { day: string; language: HomeLanguage; dense: boolean }) {
  const median = day === "median";
  return (
    <span
      className={`shrink-0 text-[11px] leading-none whitespace-nowrap ${dense ? "w-13" : "w-9"} ${
        median ? "font-bold text-[var(--accent-text)]" : "font-semibold text-slate-600"
      }`}
    >
      {median ? sayIn(language)(BABY.median) : readDayInZone(day, dense ? BABY.shortDay : BABY.weekday, language)}
    </span>
  );
}

/**
 * A chart's card, opening across the screen when pressed (`ChartZoom`). The chart is
 * drawn twice from the one function: `big` false for the card, true for the open view,
 * where it fills the screen rather than keeping the card's heights.
 */
function Card({ title, label, children }: { title: string; label: string; children: (big: boolean) => React.ReactNode }) {
  return (
    <ChartZoom title={title} zoomed={<figure aria-label={label} className="flex flex-col">{children(true)}</figure>}>
      <figure className="rounded-2xl border border-slate-200 bg-white p-4 pb-8 shadow-sm" aria-label={label}>
        <figcaption className="mb-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">{title}</figcaption>
        {children(false)}
      </figure>
    </ChartZoom>
  );
}

/** A day as the line beside an open chart names it: "tir. 12. nov.", or the median. */
function tipDay(day: string, language: HomeLanguage) {
  return day === "median" ? sayIn(language)(BABY.median) : readDayInZone(day, CHART_TIP.day, language);
}

/** What a feed was, for the tip line. */
const feedWord = (method: DayChart["feeds"][number]["method"]) =>
  method === "BOTTLE" ? BABY.bottle : method === "SOLID" ? BABY.solid : BABY.breast;

/** Hours as words for the tip line: "8 t 5 min". */
const tipHours = (hours: number, language: HomeLanguage) => durationWords(hours * 3_600_000, language);

function Key({ color, shape = "bar", label }: { color: string; shape?: "bar" | "dot" | "ring"; label: string }) {
  const mark =
    shape === "bar" ? "h-2.5 w-3.5 rounded-sm" : shape === "dot" ? "h-2 w-2 rounded-full" : "h-2.5 w-2.5 rounded-full border-2 bg-white";
  return (
    <span className="flex items-center gap-1.5 text-xs text-slate-600">
      <span aria-hidden="true" className={mark} style={shape === "ring" ? { borderColor: color } : { background: color }} />
      {label}
    </span>
  );
}

/** The period's days, then the median day apart from them under a rule. */
function withMedian(summary: PeriodSummary): { row: DayChart; median: boolean }[] {
  const rows = summary.days.map((row) => ({ row, median: false }));
  return summary.median ? [...rows, { row: summary.median, median: true }] : rows;
}

const medianRule = "mt-1 border-t border-dashed border-slate-300 pt-2";

/** One row per day on a 24-hour line: sleep as blocks, feeds and nappies as dots above and below. */
export function SleepChart({ summary, language }: { summary: PeriodSummary; language: HomeLanguage }) {
  const say = sayIn(language);
  const dense = summary.days.length > 7;
  return (
    <Card title={say(BABY.sleepChart)} label={say(BABY.sleepChart)}>
      {(big) => {
        const dots = !dense || big;
        const dot = big ? "h-2.5 w-2.5" : "h-1.5 w-1.5";
        return (
          <>
            <div aria-hidden="true" className={`flex flex-col ${big ? "min-h-0 flex-1 justify-around" : dense ? "gap-1" : "gap-2"}`}>
              {withMedian(summary).map(({ row, median }) => {
                const day = tipDay(row.day, language);
                return (
                  <div
                    key={row.day}
                    className={`flex items-center gap-2 ${median ? medianRule : ""} ${big ? "min-h-0 flex-1" : ""}`}
                    data-chart-row={row.day}
                  >
                    <DayLabel day={row.day} language={language} dense={dense} />
                    <div className={`relative flex-1 rounded bg-slate-100 ${big ? "h-[70%] max-h-12 min-h-3" : dense ? "h-2.5" : "h-5"}`}>
                      {row.sleep.map((block, index) => (
                        <span
                          key={index}
                          className="absolute inset-y-0 rounded-[3px]"
                          style={{
                            left: pct(block.from),
                            width: `max(2px, ${pct(block.to - block.from)})`,
                            background: block.night ? "var(--baby-sleep)" : "var(--baby-nap)",
                          }}
                          data-tip={`${day} · ${say(block.night ? BABY.night : BABY.nap)} ${clockOf(block.from)}–${clockOf(block.to)} · ${tipHours(block.to - block.from, language)}`}
                        />
                      ))}
                      {dots &&
                        row.feeds.map((mark, index) => (
                          <span
                            key={`f${index}`}
                            className={`tip-hit absolute top-0.5 ${dot} -translate-x-1/2 rounded-full ring-1 ring-white`}
                            style={{ left: pct(mark.at), background: babyColor("feed") }}
                            data-tip={`${day} · ${say(feedWord(mark.method))} ${clockOf(mark.at)}`}
                          />
                        ))}
                      {dots &&
                        row.diapers.map((mark, index) => (
                          <span
                            key={`d${index}`}
                            className={`tip-hit absolute bottom-0.5 ${dot} -translate-x-1/2 rounded-full ring-1 ring-white`}
                            style={{ left: pct(mark.at), background: babyColor("diaper") }}
                            data-tip={`${day} · ${say(BABY.diaper)} ${clockOf(mark.at)}`}
                          />
                        ))}
                    </div>
                  </div>
                );
              })}
            </div>
            <Axis dense={dense} />
            <div className={`${big ? "mt-2" : "mt-3"} flex flex-wrap gap-x-4 gap-y-1`}>
              <Key color="var(--baby-sleep)" label={say(BABY.night)} />
              <Key color="var(--baby-nap)" label={say(BABY.nap)} />
              {dots && <Key color={babyColor("feed")} shape="dot" label={say(BABY.feed)} />}
              {dots && <Key color={babyColor("diaper")} shape="dot" label={say(BABY.diaper)} />}
            </div>
          </>
        );
      }}
    </Card>
  );
}

/** When each feed happened, day by day, with the day's count at the end of its row. */
export function FeedChart({ summary, language }: { summary: PeriodSummary; language: HomeLanguage }) {
  const say = sayIn(language);
  const dense = summary.days.length > 7;
  const mark = (method: DayChart["feeds"][number]["method"]) =>
    method === "BOTTLE"
      ? { background: "var(--color-white)", border: `2.5px solid ${babyColor("feed")}`, borderRadius: "999px" }
      : method === "SOLID"
        ? { background: "var(--baby-feed-soft)", border: `1.5px solid ${babyColor("feed")}`, borderRadius: "2px" }
        : { background: babyColor("feed"), borderRadius: "999px" };
  return (
    <Card title={say(BABY.feedChart)} label={say(BABY.feedChart)}>
      {(big) => (
        <>
          <div aria-hidden="true" className={`flex flex-col ${big ? "min-h-0 flex-1 justify-around" : dense ? "gap-1" : "gap-2"}`}>
            {withMedian(summary).map(({ row, median }) => {
              const day = tipDay(row.day, language);
              return (
                <div key={row.day} className={`flex items-center gap-2 ${median ? medianRule : ""} ${big ? "min-h-0 flex-1" : ""}`}>
                  <DayLabel day={row.day} language={language} dense={dense} />
                  <div className={`relative flex-1 border-b border-slate-100 ${big ? "h-full max-h-10" : dense ? "h-2.5" : "h-4"}`}>
                    {row.feeds.map((feed, index) => (
                      <span
                        key={index}
                        className={`tip-hit absolute top-1/2 -translate-x-1/2 -translate-y-1/2 box-border ${big ? "h-3.5 w-3.5" : dense ? "h-2 w-2" : "h-3 w-3"}`}
                        style={{ left: pct(feed.at), ...mark(feed.method) }}
                        data-tip={`${day} · ${say(feedWord(feed.method))} ${clockOf(feed.at)}`}
                      />
                    ))}
                  </div>
                  <span className="w-5 shrink-0 text-right text-xs font-bold" style={{ color: babyColor("feed", "-text") }}>
                    {row.feedCount || ""}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="mr-7">
            <Axis dense={dense} />
          </div>
          <div className={`${big ? "mt-2" : "mt-3"} flex flex-wrap gap-x-4 gap-y-1`}>
            <Key color={babyColor("feed")} shape="dot" label={say(BABY.breast)} />
            <Key color={babyColor("feed")} shape="ring" label={say(BABY.bottle)} />
            <Key color="var(--baby-feed-soft)" label={say(BABY.solid)} />
          </div>
        </>
      )}
    </Card>
  );
}

/** The bar columns' shared frame: the days, then the median apart; and their labels underneath. */
function columnsOf(summary: PeriodSummary, language: HomeLanguage) {
  const say = sayIn(language);
  const dense = summary.days.length > 7;
  const rows = withMedian(summary);
  const label = (row: DayChart) =>
    row.day === "median" ? say(BABY.median) : readDayInZone(row.day, dense ? BABY.shortDay : BABY.weekday, language);
  const column = (median: boolean) =>
    `flex min-w-0 flex-col items-stretch justify-end ${median ? (dense ? "ml-2 w-6 shrink-0" : "ml-2 flex-1") : "flex-1"}`;
  const labels = (
    <div aria-hidden="true" className={`mt-1 flex text-center text-[10px] font-semibold text-slate-600 ${dense ? "gap-0.5" : "gap-2"}`}>
      {rows.map(({ row, median }) => (
        <span key={row.day} className={`${column(median)} ${median ? "overflow-visible whitespace-nowrap text-[var(--accent-text)]" : "truncate"} ${dense && !median ? "invisible" : ""}`}>
          {dense && median ? "Md" : label(row)}
        </span>
      ))}
    </div>
  );
  return { say, dense, rows, column, labels };
}

/** A bar's height in px; the sleep bars are this tall whatever the day held. */
const DAY_BAR_PX = 192;
/** What a column's full height stands for: one whole day. */
const DAY_HOURS = 24;
/** A block shorter than this many hours has no room for its number. */
const NUMBER_FROM_HOURS = 1.5;

/**
 * Bars per day, night under nap under awake, the awake part being whatever the sleep
 * left, and each block says its hours. A bar is drawn against a whole day: a day that is
 * over fills the column, and today reaches only as far as the day has gone — 15:00 is
 * five eighths of the way up. The median is a whole day by definition, so it fills too.
 * A day with nothing logged has no bar.
 */
export function SleepTotalsChart({ summary, language }: { summary: PeriodSummary; language: HomeLanguage }) {
  const { say, dense, rows, column, labels } = columnsOf(summary, language);
  const locale = language === "DA" ? "da-DK" : "en-GB";
  const hoursText = (value: number) =>
    dense ? String(Math.round(value)) : (Math.round(value * 10) / 10).toLocaleString(locale);
  const block = (hours: number, total: number, style: React.CSSProperties, textColor: string, top = false) =>
    hours > 0 && (
      <span
        className={`flex items-center justify-center overflow-hidden whitespace-nowrap font-semibold leading-none ${dense ? "text-[7px] tracking-tighter" : "text-[10px]"} ${top ? "rounded-t-[3px]" : ""}`}
        style={{ height: `${(hours / total) * 100}%`, color: textColor, ...style }}
        data-hours={Math.round(hours * 10) / 10}
      >
        {hours >= NUMBER_FROM_HOURS ? hoursText(hours) : ""}
      </span>
    );
  return (
    <Card title={say(BABY.sleepTotals)} label={say(BABY.sleepTotals)}>
      {(big) => (
        <>
      <div
        aria-hidden="true"
        className={`flex items-end border-b border-slate-200 ${dense ? "gap-0.5" : "gap-2"} ${big ? "min-h-0 flex-1" : ""}`}
        style={big ? undefined : { height: DAY_BAR_PX }}
      >
        {rows.map(({ row, median }) => {
          const hours = row.nightHours + row.napHours + row.awakeHours;
          const total = median ? hours : Math.max(hours, DAY_HOURS);
          return (
            <div
              key={row.day}
              className={`${column(median)} h-full`}
              data-chart-bar={row.day}
              data-tip={
                hours > 0
                  ? `${tipDay(row.day, language)} · ${say(BABY.night)} ${tipHours(row.nightHours, language)} · ${say(BABY.nap)} ${tipHours(row.napHours, language)} · ${say(BABY.awake)} ${tipHours(row.awakeHours, language)}`
                  : undefined
              }
            >
              {hours > 0 && (
                <>
                  {block(row.awakeHours, total, { background: "var(--color-slate-200)" }, "var(--color-slate-600)", true)}
                  {block(row.napHours, total, { background: "var(--baby-nap)" }, "var(--baby-sleep-text)", row.awakeHours <= 0)}
                  {block(row.nightHours, total, { background: "var(--baby-sleep)" }, "#ffffff", row.awakeHours + row.napHours <= 0)}
                </>
              )}
            </div>
          );
        })}
      </div>
      {labels}
      <div className={`${big ? "mt-2" : "mt-3"} flex flex-wrap gap-x-4 gap-y-1`}>
        <Key color="var(--baby-sleep)" label={say(BABY.night)} />
        <Key color="var(--baby-nap)" label={say(BABY.nap)} />
        <Key color="var(--color-slate-200)" label={say(BABY.awake)} />
      </div>
        </>
      )}
    </Card>
  );
}

/** Nappies per day as bars, the count on each — the median day last. */
export function DiaperTotalsChart({ summary, language }: { summary: PeriodSummary; language: HomeLanguage }) {
  const { say, dense, rows, column, labels } = columnsOf(summary, language);
  const diaperScale = Math.max(8, summary.maxDiapers);
  return (
    <Card title={say(BABY.diaperTotals)} label={say(BABY.diaperTotals)}>
      {(big) => (
        <>
          <div aria-hidden="true" className={`flex items-end border-b border-slate-200 ${dense ? "gap-0.5" : "gap-2"} ${big ? "min-h-0 flex-1" : "h-28"}`}>
            {rows.map(({ row, median }) => (
              <div
                key={row.day}
                className={`${column(median)} h-full`}
                data-tip={row.diaperCount > 0 ? `${tipDay(row.day, language)} · ${say(CHART_TIP.diapers, { n: Math.round(row.diaperCount * 10) / 10 })}` : undefined}
              >
                {row.diaperCount > 0 && (
                  <span
                    className={`flex min-h-3.5 items-start justify-center rounded-t-[3px] pt-0.5 whitespace-nowrap font-semibold leading-none text-white ${dense ? "text-[7px] tracking-tighter" : "text-[10px]"}`}
                    style={{ height: `${(row.diaperCount / diaperScale) * 93}%`, background: babyColor("diaper") }}
                  >
                    {Math.round(row.diaperCount)}
                  </span>
                )}
              </div>
            ))}
          </div>
          {labels}
        </>
      )}
    </Card>
  );
}

/** The period's medians, in words — the charts' text equivalent. */
export function PeriodAverages({ summary, language }: { summary: PeriodSummary; language: HomeLanguage }) {
  const say = sayIn(language);
  const { typical } = summary;
  const hours = (h: number) => durationWords(h * 3_600_000, language);
  const one = (value: number) => (Math.round(value * 10) / 10).toLocaleString(language === "DA" ? "da-DK" : "en-GB");
  const tile = "flex min-w-0 flex-col gap-0.5 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm";
  return (
    <div className="grid grid-cols-3 gap-2" aria-label={say(BABY.chartSummary, { sleep: hours(typical.sleepHours), feeds: one(typical.feedCount), diapers: one(typical.diaperCount) })}>
      <div className={tile}>
        <span className="text-[11px] leading-tight font-bold tracking-wide uppercase" style={{ color: babyColor("sleep", "-text") }}>{say(BABY.sleepPerDay)}</span>
        <span className="truncate text-lg font-bold text-slate-900">{hours(typical.sleepHours)}</span>
        <span className="text-xs text-slate-500">{say(BABY.nightAndNap, { night: hours(typical.nightHours), nap: hours(typical.napHours) })}</span>
      </div>
      <div className={tile}>
        <span className="text-[11px] leading-tight font-bold tracking-wide uppercase" style={{ color: babyColor("feed", "-text") }}>{say(BABY.feedsPerDay)}</span>
        <span className="truncate text-lg font-bold text-slate-900">{one(typical.feedCount)}</span>
        <span className="text-xs text-slate-500">{say(BABY.mlFromBottles, { ml: Math.round(typical.ml) })}</span>
      </div>
      <div className={tile}>
        <span className="text-[11px] leading-tight font-bold tracking-wide uppercase" style={{ color: babyColor("diaper", "-text") }}>{say(BABY.diapersPerDay)}</span>
        <span className="truncate text-lg font-bold text-slate-900">{one(typical.diaperCount)}</span>
      </div>
    </div>
  );
}

const TREND_W = 300;
const TREND_H = 96;
/** The open view's trend: wider, and as tall as the screen has room for between its panels. */
const BIG_TREND_W = 640;
const bigTrendH = (panels: number) => (panels === 1 ? 240 : panels === 2 ? 110 : 66);
const TREND_PAD = { left: 34, right: 6, top: 6, bottom: 6 };

type TrendSeries = { color: string; values: (number | null)[]; medians: (number | null)[] };

/**
 * A trend over the period: each day as a faint dot, the running median as a line through
 * them, several series on one scale. The scale runs from the step below the lowest point to
 * the step above the highest (or from zero, where `fromZero`), and **more is higher** — a
 * later bedtime, a longer nap, another feed all go up the chart.
 */
function TrendPanel({
  title,
  latest,
  latestColor,
  series,
  tick,
  step = 1,
  fromZero = false,
  threshold,
  language,
  days,
  format = tick,
  big = false,
  panels = 1,
}: {
  title?: string;
  latest?: string | null;
  latestColor?: string;
  series: TrendSeries[];
  tick: (value: number) => string;
  step?: number;
  fromZero?: boolean;
  /** The smallest change in the first series' median that counts as a trend. */
  threshold: number;
  language: HomeLanguage;
  /** Each value's day, for what a pressed dot says. */
  days: string[];
  /** A value as the pressed dot says it; the tick's wording by default. */
  format?: (value: number) => string;
  big?: boolean;
  /** How many panels share the open view, which decides how tall each is drawn. */
  panels?: number;
}) {
  const width = big ? BIG_TREND_W : TREND_W;
  const height = big ? bigTrendH(panels) : TREND_H;
  const all = series.flatMap((one) => [...one.values, ...one.medians]).filter((value): value is number => value !== null);
  if (all.length === 0) return null;
  let low = fromZero ? 0 : Math.floor(Math.min(...all) / step) * step;
  let high = Math.ceil(Math.max(...all) / step) * step;
  if (high - low < 2 * step) {
    if (!fromZero) low -= step;
    high = low + 3 * step;
  }
  const count = series[0]!.values.length;
  const innerW = width - TREND_PAD.left - TREND_PAD.right;
  const innerH = height - TREND_PAD.top - TREND_PAD.bottom;
  const x = (index: number) => TREND_PAD.left + (count === 1 ? innerW / 2 : (index / (count - 1)) * innerW);
  const y = (value: number) => TREND_PAD.top + ((high - value) / (high - low)) * innerH;
  const steps = Math.round((high - low) / step);
  const every = Math.ceil(steps / 4);
  const ticks = Array.from({ length: steps + 1 }, (_, index) => low + index * step).filter(
    (_, index) => index % every === 0 || index === steps,
  );
  // A line breaks where no day in the window had anything logged.
  const runsOf = (medians: (number | null)[]) => {
    const runs: string[] = [];
    let run: string[] = [];
    medians.forEach((value, index) => {
      if (value === null) {
        if (run.length) runs.push(run.join(" "));
        run = [];
      } else run.push(`${x(index).toFixed(1)},${y(value).toFixed(1)}`);
    });
    if (run.length) runs.push(run.join(" "));
    return runs;
  };
  return (
    <div className={big ? "flex min-h-0 flex-1 flex-col" : ""}>
      {title && (
        <div className="mb-1 flex items-baseline justify-between gap-2">
          <span className="text-sm font-semibold text-slate-700">{title}</span>
          {latest != null && (
            <span className="flex items-center gap-1.5">
              <TrendArrow direction={trendDirection(series[0]!.medians, threshold)} language={language} />
              <span className="text-lg font-bold tabular-nums" style={{ color: latestColor }} data-trend-latest={latest}>
                {latest}
              </span>
            </span>
          )}
        </div>
      )}
      <svg viewBox={`0 0 ${width} ${height}`} className={big ? "block min-h-0 w-full flex-1" : "block w-full"} aria-hidden="true">
        {ticks.map((value) => (
          <g key={value}>
            <line x1={TREND_PAD.left} x2={width - TREND_PAD.right} y1={y(value)} y2={y(value)} stroke="var(--color-slate-100)" strokeWidth="1" />
            <text x={TREND_PAD.left - 6} y={y(value)} dy="0.35em" textAnchor="end" fontSize="10" fill="var(--color-slate-500)">
              {tick(value)}
            </text>
          </g>
        ))}
        {series.map((one, which) =>
          one.values.map((value, index) =>
            value === null ? null : <circle key={`${which}-${index}`} cx={x(index)} cy={y(value)} r={big ? 3.5 : 2.5} fill={one.color} opacity="0.3" />,
          ),
        )}
        {series.map((one, which) =>
          runsOf(one.medians).map((points, index) => (
            <polyline key={`${which}-${index}`} points={points} fill="none" stroke={one.color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          )),
        )}
        {/* What a press finds: a ring wider than the dot, drawn last so the line is not in the way. */}
        {series.map((one, which) =>
          one.values.map((value, index) =>
            value === null ? null : (
              <circle
                key={`hit-${which}-${index}`}
                cx={x(index)}
                cy={y(value)}
                r={big ? 9 : 6}
                fill="transparent"
                data-tip={`${readDayInZone(days[index]!, CHART_TIP.day, language)} · ${title ? `${title} ` : ""}${format(value)}${
                  one.medians[index] != null ? ` · ${sayIn(language)(CHART_TIP.median, { value: format(one.medians[index]!) })}` : ""
                }`}
              />
            ),
          ),
        )}
      </svg>
    </div>
  );
}

/**
 * Which way a trend is heading, beside its number: up, down or level. Slate, never green
 * or red — a later bedtime or a shorter nap is neither good nor bad news by itself.
 */
function TrendArrow({ direction, language }: { direction: TrendDirection | null; language: HomeLanguage }) {
  if (!direction) return null;
  const say = sayIn(language);
  const label = say(direction === "up" ? BABY.trendUp : direction === "down" ? BABY.trendDown : BABY.trendFlat);
  const path = direction === "up" ? "M12 19V5m-6 6 6-6 6 6" : direction === "down" ? "M12 5v14m-6-6 6 6 6-6" : "M5 12h14m-6-6 6 6-6 6";
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      data-trend-direction={direction}
      className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-slate-600"
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={path} />
      </svg>
    </span>
  );
}

/** The first and last day under a trend, and what its line and dots stand for. */
function TrendFooter({
  days,
  language,
  medianLabel,
  pointLabel,
  keys = [],
  big = false,
}: {
  big?: boolean;
  days: string[];
  language: HomeLanguage;
  medianLabel: string;
  pointLabel: string;
  keys?: { color: string; label: string }[];
}) {
  const dense = days.length > 7;
  return (
    <>
      <div aria-hidden="true" className="mt-1 ml-[11.3%] flex justify-between text-[10px] text-slate-500">
        <span>{readDayInZone(days[0]!, dense ? BABY.shortDay : BABY.weekday, language)}</span>
        <span>{readDayInZone(days.at(-1)!, dense ? BABY.shortDay : BABY.weekday, language)}</span>
      </div>
      <div className={`${big ? "mt-2" : "mt-3"} flex flex-wrap gap-x-4 gap-y-1`}>
        {keys.map((key) => (
          <Key key={key.label} color={key.color} label={key.label} />
        ))}
        <span className="flex items-center gap-1.5 text-xs text-slate-600">
          <span aria-hidden="true" className="h-0.5 w-4 rounded-full bg-slate-500" />
          {medianLabel}
        </span>
        <span className="flex items-center gap-1.5 text-xs text-slate-600">
          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-slate-500 opacity-30" />
          {pointLabel}
        </span>
      </div>
    </>
  );
}

/** When the baby goes to sleep for the night and wakes in the morning, over the period. */
export function SleepTimesChart({ trend, language }: { trend: SleepTimesPoint[]; language: HomeLanguage }) {
  const say = sayIn(language);
  if (trend.every((point) => point.bedMedian === null && point.wakeMedian === null)) return null;
  const bed = trend.findLast((point) => point.bedMedian !== null)?.bedMedian;
  const wake = trend.findLast((point) => point.wakeMedian !== null)?.wakeMedian;
  const label =
    bed != null && wake != null
      ? say(BABY.sleepTimesSummary, { bed: clockOf(bed), wake: clockOf(wake) })
      : say(BABY.sleepTimes);
  const days = trend.map((point) => point.day);
  return (
    <Card title={say(BABY.sleepTimes)} label={label}>
      {(big) => (
        <>
      <div className={big ? "flex min-h-0 flex-1 flex-col gap-3" : "space-y-3"}>
        <TrendPanel
          big={big}
          panels={2}
          days={days}
          title={say(BABY.bedtime)}
          latest={bed != null ? clockOf(bed) : null}
          latestColor="var(--baby-sleep)"
          series={[{ color: "var(--baby-sleep)", values: trend.map((p) => p.bed), medians: trend.map((p) => p.bedMedian) }]}
          tick={clockOf}
          threshold={CLOCK_THRESHOLD}
          language={language}
        />
        <TrendPanel
          title={say(BABY.wakeTime)}
          latest={wake != null ? clockOf(wake) : null}
          latestColor="var(--baby-sleep-text)"
          big={big}
          panels={2}
          days={days}
          series={[{ color: "var(--baby-sleep-text)", values: trend.map((p) => p.wake), medians: trend.map((p) => p.wakeMedian) }]}
          tick={clockOf}
          threshold={CLOCK_THRESHOLD}
          language={language}
        />
      </div>
      <TrendFooter
        big={big}
        days={days}
        language={language}
        medianLabel={say(BABY.trendMedian, { n: TREND_NIGHTS })}
        pointLabel={say(BABY.oneNight)}
      />
        </>
      )}
    </Card>
  );
}

/** A bedtime or a waking that moved less than this many hours has not moved. */
const CLOCK_THRESHOLD = 10 / 60;
/** Hours of sleep or waking that changed less than this have not changed. */
const HOURS_THRESHOLD = 0.25;
/** A median count of feeds that changed less than this has not changed. */
const COUNT_THRESHOLD = 0.5;

/** Hours awake, napping and asleep at night per day: three panels, each its running median. */
export function DayTotalsTrendChart({ trend, language }: { trend: DayTrendPoint[]; language: HomeLanguage }) {
  const say = sayIn(language);
  const latest = trend.findLast((point) => point.median !== null)?.median;
  if (!latest) return null;
  const hours = (h: number) => durationWords(h * 3_600_000, language);
  const panels = [
    { key: "awake" as const, color: "var(--color-slate-500)", text: "var(--color-slate-700)", label: say(BABY.awake) },
    { key: "nap" as const, color: "var(--baby-nap)", text: "var(--baby-sleep-text)", label: say(BABY.nap) },
    { key: "night" as const, color: "var(--baby-sleep)", text: "var(--baby-sleep)", label: say(BABY.night) },
  ];
  const pick = (key: keyof DayTrendValues) => ({
    values: trend.map((point) => point.value?.[key] ?? null),
    medians: trend.map((point) => point.median?.[key] ?? null),
  });
  const days = trend.map((point) => point.day);
  return (
    <Card
      title={say(BABY.dayTotalsTrend)}
      label={say(BABY.dayTotalsTrendSummary, { awake: hours(latest.awake), nap: hours(latest.nap), night: hours(latest.night) })}
    >
      {(big) => (
        <>
      <div className={big ? "flex min-h-0 flex-1 flex-col gap-3" : "space-y-3"}>
        {panels.map((panel) => (
          <TrendPanel
            key={panel.key}
            big={big}
            panels={panels.length}
            days={days}
            format={hours}
            title={panel.label}
            latest={hours(latest[panel.key])}
            latestColor={panel.text}
            series={[{ color: panel.color, ...pick(panel.key) }]}
            tick={(h) => say(BABY.hoursTick, { n: h })}
            threshold={HOURS_THRESHOLD}
            language={language}
          />
        ))}
      </div>
      <TrendFooter
        big={big}
        days={days}
        language={language}
        medianLabel={say(BABY.trendMedianDays, { n: TREND_NIGHTS })}
        pointLabel={say(BABY.oneDay)}
      />
        </>
      )}
    </Card>
  );
}

/** Breastfeeds per day, as its running median. */
export function BreastFeedTrendChart({ trend, language }: { trend: DayTrendPoint[]; language: HomeLanguage }) {
  const say = sayIn(language);
  const latest = trend.findLast((point) => point.median !== null)?.median;
  if (!latest || trend.every((point) => !point.value?.breastFeeds)) return null;
  const one = (value: number) => (Math.round(value * 10) / 10).toLocaleString(language === "DA" ? "da-DK" : "en-GB");
  const days = trend.map((point) => point.day);
  return (
    <Card title={say(BABY.breastTrend)} label={say(BABY.breastTrendSummary, { n: one(latest.breastFeeds) })}>
      {(big) => (
        <>
      <TrendPanel
        big={big}
        days={days}
        format={one}
        title={say(BABY.breastPerDay)}
        latest={one(latest.breastFeeds)}
        latestColor={babyColor("feed", "-text")}
        series={[
          {
            color: babyColor("feed"),
            values: trend.map((point) => point.value?.breastFeeds ?? null),
            medians: trend.map((point) => point.median?.breastFeeds ?? null),
          },
        ]}
        tick={(n) => String(n)}
        step={2}
        fromZero
        threshold={COUNT_THRESHOLD}
        language={language}
      />
      <TrendFooter
        big={big}
        days={days}
        language={language}
        medianLabel={say(BABY.trendMedianDays, { n: TREND_NIGHTS })}
        pointLabel={say(BABY.oneDay)}
      />
        </>
      )}
    </Card>
  );
}
