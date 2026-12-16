import Link from "next/link";
import { requireHomeUser } from "@/lib/auth";
import { ownDb } from "@/lib/own-db";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { FormDialog } from "@/components/form-dialog";
import { ItemMenu } from "@/components/item-menu";
import { KnitStashFields } from "@/components/knit-fields";
import { addStashYarn, deleteStashYarn, updateStashYarn } from "@/app/actions/knit-stash";
import { sayIn, type Say } from "@/lib/copy/say";
import { KNITTING } from "@/lib/copy/wardrobe";
import { KNIT, KNIT_STASH } from "@/lib/copy/knitting";
import { formatOre } from "@/lib/knitting";
import { answerPattern, rankAnswers, type AmountUnit, type LineAnswer, type PatternAnswer } from "@/lib/knit-stash";
import { readKnitReading } from "@/lib/knit-reading";
import { namesInWords } from "@/lib/pantry";
import type { HomeLanguage } from "@prisma/client";

function amountIn(unit: AmountUnit, value: number, say: Say): string {
  if (unit === "grams") return say(KNIT_STASH.unitGrams, { n: value });
  if (unit === "meters") return say(KNIT_STASH.unitMeters, { n: value });
  return say(KNIT_STASH.skeinCount, { count: value });
}

function lineText(line: LineAnswer, say: Say): string {
  if (!line.match) return say(KNIT_STASH.lineMissing, { name: line.name });
  const have =
    line.unit && line.holds !== null ? amountIn(line.unit, line.holds, say) : say(KNIT_STASH.skeinCount, { count: line.match.skeins });
  return line.amount
    ? say(KNIT_STASH.lineHave, { name: line.name, have, need: line.amount })
    : say(KNIT_STASH.lineNoAmount, { name: line.name, have });
}

function verdictText(answer: PatternAnswer, sizeNames: string[], say: Say, language: HomeLanguage): string {
  if (answer.verdict === "all") return say(KNIT_STASH.canKnitAll);
  if (answer.verdict === "unknown") return say(KNIT_STASH.canKnitUnknown);
  if (answer.verdict === "none") return say(KNIT_STASH.canKnitNone);
  const names = answer.sizes.map((size) => sizeNames[size] ?? say(KNIT_STASH.sizeNumber, { n: size + 1 }));
  return say(KNIT_STASH.canKnitSome, { sizes: namesInWords(names, language) });
}

const VERDICT_STYLE: Record<PatternAnswer["verdict"], string> = {
  all: "text-[var(--accent-text)]",
  some: "text-[var(--accent-text)]",
  unknown: "text-slate-600",
  none: "text-slate-500",
};

/**
 * The yarn kept at home, and what can be knitted from it. Theirs, not the home's, like
 * everything under Knitting. "What can I knit?" holds every pattern whose yarn is written
 * in against the stash (`answerPattern`), best first.
 */
export default async function YarnPage() {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const language = user.homeLanguage;
  const db = ownDb(user.id);

  const [stash, patterns] = await Promise.all([
    db.knitStashYarn.findMany({ orderBy: [{ name: "asc" }, { color: "asc" }] }),
    db.knitPattern.findMany({
      where: { complete: true },
      select: {
        id: true,
        name: true,
        reading: true,
        yarns: { select: { name: true, amount: true }, orderBy: { position: "asc" } },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const withYarn = patterns.filter((pattern) => pattern.yarns.length > 0);
  const answers = rankAnswers(
    withYarn.map((pattern) => {
      const sizes = readKnitReading(pattern.reading)?.sizes ?? [];
      return { pattern, sizes, answer: answerPattern(pattern.yarns, stash, sizes.length || undefined) };
    }),
  );
  const skeins = stash.reduce((sum, yarn) => sum + yarn.skeins, 0);
  const value = stash.reduce((sum, yarn) => sum + yarn.skeins * (yarn.pricePerSkein ?? 0), 0);

  return (
    <div>
      <PageHeader title={say(KNITTING.yarnTitle)} description={say(KNIT.privateNote)} />

      {stash.length > 0 && (
        <section className="mb-6" data-can-knit>
          <h2 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">{say(KNIT_STASH.canKnitHeading)}</h2>
          {answers.length === 0 ? (
            <p className="text-sm text-slate-500">{say(KNIT_STASH.noPatterns)}</p>
          ) : (
            <Card padded={false}>
              <ul className="divide-y divide-slate-100">
                {answers.map(({ pattern, sizes, answer }) => (
                  <li key={pattern.id} data-can-knit-pattern={answer.verdict}>
                    <Link href={`/patterns/${pattern.id}`} className="press-card block px-5 py-3">
                      <p className="font-medium text-slate-800">{pattern.name}</p>
                      <p className={`text-sm font-medium ${VERDICT_STYLE[answer.verdict]}`}>
                        {answer.verdict === "all" || answer.verdict === "some" ? "✓ " : ""}
                        {verdictText(answer, sizes, say, language)}
                      </p>
                      <ul className="mt-1 space-y-0.5">
                        {answer.lines.map((line, index) => (
                          <li key={index} className="text-xs text-slate-500">
                            {lineText(line, say)}
                          </li>
                        ))}
                      </ul>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {patterns.length > withYarn.length && answers.length > 0 && (
            <p className="mt-2 text-xs text-slate-500">
              {say(KNIT_STASH.noPatternYarn, { count: patterns.length - withYarn.length })}
            </p>
          )}
        </section>
      )}

      {stash.length === 0 ? (
        <EmptyState icon="🧶">{say(KNIT_STASH.empty)}</EmptyState>
      ) : (
        <section>
          <h2 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
            {say(KNITTING.yarnTitle)} · {say(KNIT_STASH.totalLine, { skeins: say(KNIT_STASH.skeinCount, { count: skeins }), value: formatOre(value, language) })}
          </h2>
          <Card padded={false}>
            <ul className="divide-y divide-slate-100">
              {stash.map((yarn) => {
                const details = [yarn.color, yarn.batch && `${say(KNIT.batch).toLowerCase()} ${yarn.batch}`].filter(Boolean).join(" · ");
                const band = [
                  yarn.gramsPerSkein && say(KNIT_STASH.unitGrams, { n: yarn.gramsPerSkein }),
                  yarn.metersPerSkein && say(KNIT_STASH.unitMeters, { n: yarn.metersPerSkein }),
                ]
                  .filter(Boolean)
                  .join(" / ");
                return (
                  <li key={yarn.id} className="flex items-center gap-2 py-2 pr-2 pl-5" data-stash-yarn>
                    <div className="min-w-0 flex-1">
                      <p className={`font-medium break-words ${yarn.skeins === 0 ? "text-slate-400" : "text-slate-800"}`}>{yarn.name}</p>
                      {(details || band) && <p className="text-xs text-slate-500">{[details, band].filter(Boolean).join(" · ")}</p>}
                    </div>
                    <span className="shrink-0 text-sm font-medium tabular-nums text-slate-700">
                      {yarn.skeins === 0 ? say(KNIT_STASH.usedUp) : say(KNIT_STASH.skeinCount, { count: yarn.skeins })}
                    </span>
                    <ItemMenu
                      name="id"
                      id={yarn.id}
                      label={yarn.name}
                      editTitle={say(KNIT_STASH.edit)}
                      editAction={updateStashYarn}
                      deleteTitle={say(KNIT_STASH.delete)}
                      deleteMessage={say(KNIT_STASH.deleteMessage, { name: yarn.name })}
                      deleteAction={deleteStashYarn}
                    >
                      <KnitStashFields yarn={yarn} language={language} idPrefix={`edit-${yarn.id}`} />
                    </ItemMenu>
                  </li>
                );
              })}
            </ul>
          </Card>
        </section>
      )}

      <FormDialog
        triggerLabel={say(KNIT_STASH.add)}
        triggerShape="fab"
        title={say(KNIT_STASH.add)}
        submitLabel={say(KNIT_STASH.add)}
        action={addStashYarn}
      >
        <KnitStashFields language={language} idPrefix="new-stash" />
      </FormDialog>
    </div>
  );
}
