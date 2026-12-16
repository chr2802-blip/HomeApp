"use client";

import { useState } from "react";
import { Input, Label } from "@/components/ui";
import { useLanguage } from "@/components/language-provider";
import { sayIn } from "@/lib/copy/say";
import { KNIT_PATTERN } from "@/lib/copy/knitting";
import { MAX_PATTERN_YARNS, type PatternYarn } from "@/lib/knit-pattern";

type Row = { key: number; name: string; amount: string };

/**
 * The yarns a pattern calls for, as rows of name and amount — none to start with, and
 * a row added per press. Each row is two repeated fields (`yarnName`, `yarnAmount`), so
 * inside a form the action reads them with `getAll`; `onChange` hands the rows to a sheet
 * that is not a form (the add sheet, which uploads first).
 */
export function KnitPatternYarns({
  initial = [],
  onChange,
  idPrefix,
}: {
  initial?: PatternYarn[];
  onChange?: (yarns: PatternYarn[]) => void;
  idPrefix: string;
}) {
  const say = sayIn(useLanguage());
  const [rows, setRows] = useState<Row[]>(() =>
    initial.map((yarn, index) => ({ key: index, name: yarn.name, amount: yarn.amount ?? "" })),
  );
  const [next, setNext] = useState(initial.length);

  const update = (changed: Row[]) => {
    setRows(changed);
    onChange?.(changed.map((row) => ({ name: row.name, amount: row.amount || null })));
  };

  return (
    <fieldset data-pattern-yarns>
      <legend className="text-sm font-medium text-slate-700">{say(KNIT_PATTERN.yarnHeading)}</legend>
      <p className="mb-2 text-xs text-slate-500">{say(KNIT_PATTERN.yarnOptional)}</p>
      <ul className="space-y-2">
        {rows.map((row, index) => (
          <li key={row.key} className="flex items-end gap-2 rounded-xl bg-slate-50 p-2.5">
            <div className="min-w-0 flex-[3]">
              <Label htmlFor={`${idPrefix}-yarn-${row.key}`} className="text-xs">
                {say(KNIT_PATTERN.yarnName)}
              </Label>
              <Input
                id={`${idPrefix}-yarn-${row.key}`}
                name="yarnName"
                value={row.name}
                maxLength={120}
                placeholder={say(KNIT_PATTERN.yarnNamePlaceholder)}
                onChange={(event) => update(rows.map((one, i) => (i === index ? { ...one, name: event.target.value } : one)))}
              />
            </div>
            <div className="min-w-0 flex-[2]">
              <Label htmlFor={`${idPrefix}-amount-${row.key}`} className="text-xs">
                {say(KNIT_PATTERN.yarnAmount)}
              </Label>
              <Input
                id={`${idPrefix}-amount-${row.key}`}
                name="yarnAmount"
                value={row.amount}
                maxLength={120}
                placeholder={say(KNIT_PATTERN.yarnAmountPlaceholder)}
                onChange={(event) => update(rows.map((one, i) => (i === index ? { ...one, amount: event.target.value } : one)))}
              />
            </div>
            <button
              type="button"
              aria-label={say(KNIT_PATTERN.removeYarn, { name: row.name || say(KNIT_PATTERN.aYarn) })}
              onClick={() => update(rows.filter((_, i) => i !== index))}
              className="press-icon grid h-10 w-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:text-slate-700"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
              </svg>
            </button>
          </li>
        ))}
      </ul>
      {rows.length < MAX_PATTERN_YARNS && (
        <button
          type="button"
          onClick={() => {
            update([...rows, { key: next, name: "", amount: "" }]);
            setNext(next + 1);
          }}
          className="press-text tap-inline mt-2 text-sm font-medium text-[var(--accent-text)]"
        >
          <span aria-hidden="true">+ </span>
          {say(KNIT_PATTERN.addYarn)}
        </button>
      )}
    </fieldset>
  );
}
