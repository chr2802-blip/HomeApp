"use client";

import { useEffect, useState } from "react";
import type { BabySex, HomeLanguage } from "@prisma/client";
import { useLanguage } from "@/components/language-provider";
import { Modal, ModalBody } from "@/components/modal";
import { DialogForm } from "@/components/form-dialog";
import { ItemMenu } from "@/components/item-menu";
import { Card, EmptyState, Input, Label } from "@/components/ui";
import { sayIn } from "@/lib/copy/say";
import { GROWTH } from "@/lib/copy/baby";
import { DATE } from "@/lib/copy/dates";
import { readDayInZone } from "@/lib/time";
import { ageOn } from "@/lib/baby-milestones";
import {
  GROWTH_MEASURES,
  GROWTH_UNIT,
  ageInDays,
  chartSpanDays,
  measureText,
  percentileCurves,
  percentileOf,
  percentileText,
  readUnit,
  storedOf,
  type GrowthMeasure,
  type GrowthRow,
} from "@/lib/baby-growth";
import { createGrowth, deleteGrowth, setBabySex, updateGrowth } from "@/app/actions/baby-growth";
import { GROWTH_ADD } from "./growth-events";
import { ChartZoom } from "./chart-zoom";

const TITLE = { weight: GROWTH.weight, length: GROWTH.length, head: GROWTH.head } as const;
const ICON: Record<GrowthMeasure, string> = { weight: "⚖️", length: "📏", head: "👶" };

/**
 * The growth tab: the baby's weight, length and head circumference, each on its own chart
 * against the WHO's percentile curves, then every measurement as a row. The "+" (the
 * log's, portalled over every tab) opens the add sheet by event, like the milestones'.
 */
export function GrowthView({
  rows,
  sex,
  bornOn,
  babyName,
  today,
}: {
  rows: GrowthRow[];
  sex: BabySex | null;
  bornOn: string | null;
  babyName: string;
  today: string;
}) {
  const language = useLanguage();
  const say = sayIn(language);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    const open = () => setAdding(true);
    window.addEventListener(GROWTH_ADD, open);
    return () => window.removeEventListener(GROWTH_ADD, open);
  }, []);
  const close = () => setAdding(false);
  // Oldest first for the charts; the list reads newest first.
  const ordered = [...rows].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Modal open={adding} onClose={close} title={say(GROWTH.add)}>
        {adding && (
          <DialogForm action={createGrowth} submitLabel={say(GROWTH.save)} onDone={close} onCancel={close}>
            <GrowthFields today={today} bornOn={bornOn} />
          </DialogForm>
        )}
      </Modal>

      {!bornOn ? (
        <p className="rounded-2xl bg-[var(--band)] px-4 py-3 text-sm text-slate-700">{say(GROWTH.needsBorn, { name: babyName })}</p>
      ) : !sex ? (
        <SexQuestion babyName={babyName} />
      ) : null}

      {rows.length === 0 ? (
        <EmptyState art="home">
          <p className="font-display text-lg text-slate-800">{say(GROWTH.emptyTitle)}</p>
          <p className="mt-1">{say(GROWTH.emptyHint)}</p>
        </EmptyState>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {GROWTH_MEASURES.map((measure) => (
              <GrowthChart key={measure} measure={measure} rows={ordered} sex={sex} bornOn={bornOn} babyName={babyName} language={language} />
            ))}
          </div>
          <p className="px-1 text-xs text-slate-500">{say(GROWTH.source)}</p>
          <MeasurementsButton rows={[...ordered].reverse()} sex={sex} bornOn={bornOn} today={today} language={language} />
        </>
      )}
    </div>
  );
}

function SexQuestion({ babyName }: { babyName: string }) {
  const say = sayIn(useLanguage());
  return (
    <form action={setBabySex} className="rounded-2xl bg-[var(--band)] px-4 py-3">
      <p className="text-sm text-slate-700">{say(GROWTH.needsSex, { name: babyName })}</p>
      <div className="mt-2 flex gap-2">
        {(["BOY", "GIRL"] as const).map((sex) => (
          <button
            key={sex}
            name="sex"
            value={sex}
            className="press-button h-10 flex-1 rounded-xl bg-white font-semibold text-[var(--accent-text)] shadow-sm"
          >
            {say(sex === "BOY" ? GROWTH.boy : GROWTH.girl)}
          </button>
        ))}
      </div>
    </form>
  );
}

const PAD = { left: 34, right: 26, top: 8, bottom: 22 };

/**
 * One measure's chart: the five WHO curves in slate, the 50th darker, and the baby's own
 * line on top in the home's colour — the household's own progress. The heading carries
 * the latest value and its percentile, the number a health visitor would say out loud.
 */
function GrowthChart({
  measure,
  rows,
  sex,
  bornOn,
  babyName,
  language,
}: {
  measure: GrowthMeasure;
  rows: GrowthRow[];
  sex: BabySex | null;
  bornOn: string | null;
  babyName: string;
  language: HomeLanguage;
}) {
  const say = sayIn(language);
  const comma = language === "DA";
  const unit = GROWTH_UNIT[measure].unit;
  const points = rows
    .map((row) => ({ row, stored: storedOf(row, measure) }))
    .filter((point): point is { row: GrowthRow; stored: number } => point.stored !== null)
    .map(({ row, stored }) => ({
      date: row.date,
      days: bornOn ? ageInDays(bornOn, row.date) : null,
      value: readUnit(measure, stored),
      stored,
    }));
  const latest = points.at(-1);
  const latestP = latest ? percentileOf(measure, sex, bornOn, latest.date, latest.stored) : null;

  const placed = points.filter((point): point is typeof point & { days: number } => point.days !== null && point.days >= 0);
  const span = chartSpanDays(Math.max(0, ...placed.map((point) => point.days)));
  const curves = sex ? percentileCurves(measure, sex, span) : [];
  const values = [...placed.map((point) => point.value), ...curves.flatMap((curve) => curve.line.map(([, value]) => value))];
  const decimals = measure === "weight" ? 0 : 0;
  const step = measure === "weight" ? (span > 800 ? 4 : 2) : span > 800 ? 10 : 5;
  const low = values.length ? Math.floor(Math.min(...values) / step) * step : 0;
  const high = values.length ? Math.ceil(Math.max(...values) / step) * step : step;
  const yTicks: number[] = [];
  for (let v = low; v <= high + 1e-9; v += step) yTicks.push(v);
  const months = span / 30.4375;
  const monthStep = months <= 6 ? 1 : months <= 12 ? 2 : months <= 24 ? 4 : 12;
  const xTicks: number[] = [];
  for (let m = 0; m <= months + 0.01; m += monthStep) xTicks.push(m);
  const xLabel = (m: number) =>
    monthStep === 12 ? say(GROWTH.axisYears, { n: String(m / 12) }) : say(GROWTH.axisMonths, { n: String(Math.round(m)) });

  const plot = (W: number, H: number, svgClass: string) => {
        const innerW = W - PAD.left - PAD.right;
        const innerH = H - PAD.top - PAD.bottom;
        const x = (days: number) => PAD.left + (days / span) * innerW;
        const y = (value: number) => PAD.top + ((high - value) / Math.max(high - low, 1e-6)) * innerH;
        return (
        <svg viewBox={`0 0 ${W} ${H}`} className={svgClass} role="img" aria-label={say(TITLE[measure])}>
          {yTicks.map((value) => (
            <g key={value}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(value)} y2={y(value)} stroke="var(--color-slate-100)" strokeWidth="1" />
              <text x={PAD.left - 5} y={y(value)} dy="0.35em" textAnchor="end" fontSize="10" fill="var(--color-slate-500)">
                {value.toFixed(decimals)}
              </text>
            </g>
          ))}
          {xTicks.map((m) => (
            <text key={m} x={x(m * 30.4375)} y={H - 6} textAnchor="middle" fontSize="10" fill="var(--color-slate-500)">
              {xLabel(m)}
            </text>
          ))}
          {/* The band between the 15th and the 85th: where most babies are. */}
          {curves.length === 5 && (
            <path
              d={`M${curves[1]!.line.map(([d, v]) => `${x(d).toFixed(1)},${y(v).toFixed(1)}`).join(" L")} L${[...curves[3]!.line]
                .reverse()
                .map(([d, v]) => `${x(d).toFixed(1)},${y(v).toFixed(1)}`)
                .join(" L")} Z`}
              fill="var(--accent)"
              opacity="0.07"
            />
          )}
          {curves.map((curve) => {
            const end = curve.line.at(-1)!;
            const median = curve.percentile === 50;
            return (
              <g key={curve.percentile}>
                <polyline
                  points={curve.line.map(([d, v]) => `${x(d).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}
                  fill="none"
                  stroke={median ? "var(--color-slate-400)" : "var(--color-slate-300)"}
                  strokeWidth={median ? 1.5 : 1}
                  strokeDasharray={curve.percentile === 3 || curve.percentile === 97 ? "3 3" : undefined}
                />
                <text x={x(end[0]) + 3} y={y(end[1])} dy="0.35em" fontSize="9" fill="var(--color-slate-500)">
                  {curve.percentile}
                </text>
              </g>
            );
          })}
          <polyline
            points={placed.map((point) => `${x(point.days).toFixed(1)},${y(point.value).toFixed(1)}`).join(" ")}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {placed.map((point) => (
            <circle
              key={point.date}
              cx={x(point.days)}
              cy={y(point.value)}
              r="3.5"
              fill="var(--color-white)"
              stroke="var(--accent)"
              strokeWidth="2"
            >
              <title>{`${babyName}: ${measureText(measure, point.stored, comma)} ${unit}`}</title>
            </circle>
          ))}
          {/* What a press in the open view finds: a ring wider than the point. */}
          {placed.map((point) => {
            const p = percentileOf(measure, sex, bornOn, point.date, point.stored);
            const parts = [
              readDayInZone(point.date, DATE.dayMonthYear, language),
              bornOn ? ageOn(bornOn, point.date, language) : null,
              `${measureText(measure, point.stored, comma)} ${unit}`,
              p !== null ? say(GROWTH.percentileOf, { p: percentileText(p) }) : null,
            ];
            return (
              <circle
                key={`hit-${point.date}`}
                cx={x(point.days)}
                cy={y(point.value)}
                r="10"
                fill="transparent"
                data-tip={parts.filter(Boolean).join(" · ")}
              />
            );
          })}
        </svg>
      );
      };
  const head = (withTitle: boolean) => (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {withTitle && (
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-800" style={{ fontFamily: "inherit" }}>
              <span aria-hidden>{ICON[measure]}</span>
              {say(TITLE[measure])}
            </h2>
          )}
          {latest && (
            <p className="mt-0.5 text-sm text-slate-600">
              <span className="font-semibold tabular-nums text-slate-800">
                {measureText(measure, latest.stored, comma)} {unit}
              </span>
              {bornOn && <> · {ageOn(bornOn, latest.date, language)}</>}
            </p>
          )}
        </div>
        {latestP !== null && (
          <div className="shrink-0 text-right">
            <p className="text-xl font-bold tabular-nums text-[var(--accent-text)]" data-percentile={percentileText(latestP)}>
              {percentileText(latestP)}
              <span className="text-sm">%</span>
            </p>
            <p className="text-xs text-slate-500">{say(GROWTH.percentile)}</p>
          </div>
        )}
      </div>

    </>
  );
  return (
    <ChartZoom
      title={say(TITLE[measure])}
      zoomed={
        <div className="flex h-full flex-col">
          {head(false)}
          {placed.length > 0 && plot(720, 300, "mt-2 block min-h-0 w-full flex-1")}
        </div>
      }
    >
      <Card className="!p-4 !pb-8" data-growth-chart={measure}>
        {head(true)}
        {placed.length > 0 && plot(320, 200, "mt-2 block w-full")}
      </Card>
    </ChartZoom>
  );
}

/**
 * The measurements as one button under the charts, opening a sheet with every row: the
 * charts are what the tab is for, and a health visitor's year of visits is a long list.
 */
function MeasurementsButton(props: React.ComponentProps<typeof Measurements>) {
  const say = sayIn(props.language);
  const [open, setOpen] = useState(false);
  const latest = props.rows[0];
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="press-card flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left shadow-sm"
      >
        <span className="min-w-0">
          <span className="block font-semibold text-slate-800">
            {say(GROWTH.measurements)} · {props.rows.length}
          </span>
          {latest && (
            <span className="block truncate text-xs text-slate-500">
              {say(GROWTH.latestOn, { day: readDayInZone(latest.date, DATE.dayMonthYear, props.language) })}
            </span>
          )}
        </span>
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="m9 6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={say(GROWTH.allMeasurements)}>
        <ModalBody className="!p-0">
          <Measurements {...props} />
        </ModalBody>
      </Modal>
    </>
  );
}

/** Every measurement, newest first: the day, the age, and the three values with their percentiles. */
function Measurements({
  rows,
  sex,
  bornOn,
  today,
  language,
}: {
  rows: GrowthRow[];
  sex: BabySex | null;
  bornOn: string | null;
  today: string;
  language: HomeLanguage;
}) {
  const say = sayIn(language);
  const comma = language === "DA";
  return (
    <section>
      <div className="divide-y divide-slate-100">
        {rows.map((row) => {
          const dayText = readDayInZone(row.date, DATE.dayMonthYear, language);
          return (
            <div key={row.id} className="flex items-start gap-3 px-4 py-3" data-growth-row={row.date}>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-slate-800">{dayText}</p>
                {bornOn && <p className="text-xs text-slate-500">{ageOn(bornOn, row.date, language)}</p>}
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-slate-700">
                  {GROWTH_MEASURES.map((measure) => {
                    const stored = storedOf(row, measure);
                    if (stored === null) return null;
                    const p = percentileOf(measure, sex, bornOn, row.date, stored);
                    return (
                      <span key={measure} className="tabular-nums">
                        <span className="text-slate-500">{say(measure === "head" ? GROWTH.headShort : TITLE[measure])}</span>{" "}
                        {measureText(measure, stored, comma)} {GROWTH_UNIT[measure].unit}
                        {p !== null && <span className="text-slate-500"> ({percentileText(p)}%)</span>}
                      </span>
                    );
                  })}
                </div>
              </div>
              <ItemMenu
                name="growthId"
                id={row.id}
                label={dayText}
                editTitle={say(GROWTH.edit)}
                editAction={updateGrowth}
                deleteTitle={say(GROWTH.delete)}
                deleteMessage={say(GROWTH.deleteAsk, { day: dayText })}
                deleteAction={deleteGrowth}
                className="-mr-2"
              >
                <GrowthFields row={row} today={today} bornOn={bornOn} />
              </ItemMenu>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** The day and the three measurements, each optional: a kitchen scale measures one. */
function GrowthFields({ row, today, bornOn }: { row?: GrowthRow; today: string; bornOn: string | null }) {
  const language = useLanguage();
  const say = sayIn(language);
  const comma = language === "DA";
  const value = (measure: GrowthMeasure) => {
    const stored = row ? storedOf(row, measure) : null;
    return stored === null ? "" : measureText(measure, stored, comma);
  };
  return (
    <>
      <div className="space-y-1">
        <Label htmlFor="growth-date">{say(GROWTH.day)}</Label>
        <Input
          id="growth-date"
          name="date"
          type="date"
          required
          max={today}
          min={bornOn ?? undefined}
          defaultValue={row?.date ?? today}
          className="h-12 text-base"
        />
      </div>
      <p className="text-xs text-slate-500">{say(GROWTH.fieldsHint)}</p>
      {GROWTH_MEASURES.map((measure) => (
        <div key={measure} className="space-y-1">
          <Label htmlFor={`growth-${measure}`}>
            {say(TITLE[measure])} ({GROWTH_UNIT[measure].unit})
          </Label>
          <Input
            id={`growth-${measure}`}
            name={measure}
            inputMode="decimal"
            autoComplete="off"
            defaultValue={value(measure)}
            className="h-12 text-base tabular-nums"
          />
        </div>
      ))}
    </>
  );
}
