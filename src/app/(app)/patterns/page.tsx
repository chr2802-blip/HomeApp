import Link from "next/link";
import { requireHomeUser } from "@/lib/auth";
import { ownDb } from "@/lib/own-db";
import { EmptyState, PageHeader } from "@/components/ui";
import { KnitPatternAdd } from "@/components/knit-pattern-add";
import { KnitPatternYarns } from "@/components/knit-pattern-yarns";
import { ItemMenu } from "@/components/item-menu";
import { Input, Label } from "@/components/ui";
import { deleteKnitPattern, updateKnitPattern } from "@/app/actions/knit-patterns";
import { sayIn } from "@/lib/copy/say";
import { KNIT, KNIT_PATTERN } from "@/lib/copy/knitting";
import { formatBytes } from "@/lib/knit-pattern";
import { namesInWords } from "@/lib/pantry";

/**
 * Every pattern this person keeps as a PDF — theirs, not the home's — newest first, with
 * the projects knitted from each. A pattern is added with the "+", or arrives here from
 * the phone's share menu (`/patterns/share`).
 */
export default async function PatternsPage() {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const language = user.homeLanguage;
  const db = ownDb(user.id);

  const [patterns, projects] = await Promise.all([
    db.knitPattern.findMany({
      where: { complete: true },
      select: {
        id: true,
        name: true,
        size: true,
        yarns: { select: { name: true, amount: true }, orderBy: { position: "asc" } },
        projects: { select: { name: true }, orderBy: { createdAt: "asc" } } },
      orderBy: { createdAt: "desc" },
    }),
    db.knitProject.findMany({ where: { finishedOn: null }, select: { id: true, name: true }, orderBy: { createdAt: "desc" } }),
  ]);

  return (
    <div>
      <PageHeader title={say(KNIT_PATTERN.title)} description={say(KNIT.privateNote)} />

      {patterns.length === 0 ? (
        <EmptyState icon="📄">{say(KNIT_PATTERN.empty)}</EmptyState>
      ) : (
        <ul className="space-y-2">
          {patterns.map((pattern) => (
            <li key={pattern.id} className="flex items-center gap-1 rounded-2xl border border-slate-200 bg-white pr-1 shadow-sm">
              <Link
                href={`/patterns/${pattern.id}`}
                className="press-card flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-3"
                data-knit-pattern
              >
                <span className="grid h-14 w-11 shrink-0 place-items-center rounded-lg bg-[color-mix(in_srgb,var(--accent)_14%,white)] text-[11px] font-bold text-[var(--accent-text)]">
                  PDF
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-slate-800">{pattern.name}</p>
                  <p className="truncate text-xs text-slate-500">
                    {pattern.projects.length > 0
                      ? say(KNIT_PATTERN.usedBy, { names: namesInWords(pattern.projects.map((p) => p.name), language) })
                      : formatBytes(pattern.size, language)}
                  </p>
                  {pattern.yarns.length > 0 && (
                    <p className="truncate text-xs text-slate-500" data-pattern-yarn-line>
                      🧶 {pattern.yarns.map((yarn) => (yarn.amount ? `${yarn.name} · ${yarn.amount}` : yarn.name)).join(", ")}
                    </p>
                  )}
                </div>
              </Link>
              <ItemMenu
                name="id"
                id={pattern.id}
                label={pattern.name}
                editTitle={say(KNIT_PATTERN.edit)}
                editAction={updateKnitPattern}
                deleteTitle={say(KNIT_PATTERN.delete)}
                deleteMessage={say(KNIT_PATTERN.deleteMessage, { name: pattern.name })}
                deleteAction={deleteKnitPattern}
              >
                <div className="space-y-5">
                  <div>
                    <Label htmlFor={`pattern-name-${pattern.id}`}>{say(KNIT_PATTERN.name)}</Label>
                    <Input id={`pattern-name-${pattern.id}`} name="name" defaultValue={pattern.name} maxLength={120} required />
                  </div>
                  <KnitPatternYarns initial={pattern.yarns} idPrefix={`edit-${pattern.id}`} />
                </div>
              </ItemMenu>
            </li>
          ))}
        </ul>
      )}

      <KnitPatternAdd projects={projects} trigger="fab" />
    </div>
  );
}
