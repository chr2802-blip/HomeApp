import { requireHomeUser } from "@/lib/auth";
import { ownDb } from "@/lib/own-db";
import { Card, Input, Label, PageHeader, Textarea } from "@/components/ui";
import { FormDialog } from "@/components/form-dialog";
import { ItemMenu } from "@/components/item-menu";
import { Collapsible } from "@/components/collapsible";
import { addKnitAbbreviation, deleteKnitAbbreviation, updateKnitAbbreviation } from "@/app/actions/knit-abbreviations";
import { sayIn } from "@/lib/copy/say";
import { KNIT_ABBR } from "@/lib/copy/knitting";
import { KNIT_ABBREVIATIONS } from "@/lib/copy/knit-abbreviations";
import type { HomeLanguage } from "@prisma/client";

/**
 * The knitter's abbreviations: their own, which they keep here, and the built-in
 * glossary the steps also explain with, folded away underneath so it can be looked up.
 */
export default async function KnitAbbreviationsPage() {
  const user = await requireHomeUser();
  const language = user.homeLanguage;
  const say = sayIn(language);
  const own = await ownDb(user.id).knitAbbreviation.findMany({ orderBy: { short: "asc" } });

  return (
    <div>
      <PageHeader title={say(KNIT_ABBR.title)} description={say(KNIT_ABBR.intro)} />

      <section className="mb-6" data-knit-abbr-own>
        <h2 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">{say(KNIT_ABBR.ownHeading)}</h2>
        {own.length === 0 ? (
          <p className="text-sm text-slate-500">{say(KNIT_ABBR.ownEmpty)}</p>
        ) : (
          <Card padded={false}>
            <ul className="divide-y divide-slate-100">
              {own.map((entry) => (
                <li key={entry.id} className="flex items-center gap-2 py-2 pr-2 pl-5" data-knit-abbr-row>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-800">{entry.short}</p>
                    <p className="text-sm break-words text-slate-600">{entry.meaning}</p>
                  </div>
                  <ItemMenu
                    name="id"
                    id={entry.id}
                    label={entry.short}
                    editTitle={say(KNIT_ABBR.edit)}
                    editAction={updateKnitAbbreviation}
                    deleteTitle={say(KNIT_ABBR.delete)}
                    deleteMessage={say(KNIT_ABBR.deleteMessage, { short: entry.short })}
                    deleteAction={deleteKnitAbbreviation}
                  >
                    <AbbreviationFields entry={entry} language={language} idPrefix={`edit-${entry.id}`} />
                  </ItemMenu>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>

      {(["danish", "english"] as const).map((tongue) => {
        const entries = Object.entries(KNIT_ABBREVIATIONS[tongue]);
        return (
          <section key={tongue} className="mb-4">
            <Collapsible
              headingClassName="mb-2"
              summary={`${say(tongue === "danish" ? KNIT_ABBR.builtinDanish : KNIT_ABBR.builtinEnglish)} (${entries.length})`}
            >
              <Card padded={false}>
                <dl className="divide-y divide-slate-100">
                  {entries.map(([short, meaning]) => (
                    <div key={short} className="flex gap-3 px-5 py-2 text-sm">
                      <dt className="w-20 shrink-0 font-semibold text-slate-800">{short}</dt>
                      <dd className="min-w-0 text-slate-600">{meaning[language]}</dd>
                    </div>
                  ))}
                </dl>
              </Card>
            </Collapsible>
          </section>
        );
      })}

      <FormDialog
        triggerLabel={say(KNIT_ABBR.add)}
        triggerShape="fab"
        title={say(KNIT_ABBR.add)}
        submitLabel={say(KNIT_ABBR.add)}
        action={addKnitAbbreviation}
      >
        <AbbreviationFields language={language} idPrefix="new-abbr" />
      </FormDialog>
    </div>
  );
}

function AbbreviationFields({
  entry,
  language,
  idPrefix,
}: {
  entry?: { short: string; meaning: string };
  language: HomeLanguage;
  idPrefix: string;
}) {
  const say = sayIn(language);
  return (
    <>
      <div className="space-y-1">
        <Label htmlFor={`${idPrefix}-short`}>{say(KNIT_ABBR.short)}</Label>
        <Input
          id={`${idPrefix}-short`}
          name="short"
          required
          autoCapitalize="none"
          defaultValue={entry?.short ?? ""}
          placeholder={say(KNIT_ABBR.shortPlaceholder)}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${idPrefix}-meaning`}>{say(KNIT_ABBR.meaning)}</Label>
        <Textarea
          id={`${idPrefix}-meaning`}
          name="meaning"
          required
          rows={3}
          defaultValue={entry?.meaning ?? ""}
          placeholder={say(KNIT_ABBR.meaningPlaceholder)}
        />
      </div>
    </>
  );
}
