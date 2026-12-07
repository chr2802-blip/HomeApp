import { requireHomeUser } from "@/lib/auth";
import { homeDb } from "@/lib/home-db";
import { openItemCounts } from "@/lib/list-counts";
import { createList } from "@/app/actions/lists";
import { Input, Label, PageHeader } from "@/components/ui";
import { FormDialog } from "@/components/form-dialog";
import { AmountsField } from "@/components/amounts-field";
import { GroupingField } from "@/components/grouping-field";
import { PhotoField } from "@/components/photo-field";
import { EmojiField } from "@/components/emoji-field";
import { ListDirectory, type ListSummary } from "@/components/list-directory";
import { sayIn } from "@/lib/copy/say";
import { LISTS } from "@/lib/copy/lists";

export default async function ListsPage() {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);

  // The lists themselves, and how much of each is still open. Two queries rather than
  // one because a relation can only be counted one way per query — see `openItemCounts`
  // — and both are counts, so neither fetches an item row to arrive at a number.
  const [lists, open] = await Promise.all([
    homeDb(user.homeId).list.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        _count: { select: { items: true } },
      },
    }),
    openItemCounts(user.homeId),
  ]);

  const summaries: ListSummary[] = lists.map((list) => ({
      id: list.id,
      title: list.title,
      photoId: list.photoId,
      emoji: list.emoji,
      trackAmounts: list.trackAmounts,
      grouping: list.grouping,
      open: open.get(list.id) ?? 0,
      total: list._count.items,
    }));

  return (
    <>
      <PageHeader
        title={say(LISTS.title)}
        description={say(LISTS.description)}
        action={
          <FormDialog
            triggerLabel={say(LISTS.newList)}
            triggerShape="fab"
            title={say(LISTS.newList)}
            submitLabel={say(LISTS.createList)}
            action={createList}
          >
            <div className="space-y-1">
              <Label htmlFor="title">{say(LISTS.listName)}</Label>
              <Input id="title" name="title" placeholder={say(LISTS.namePlaceholder)} required autoFocus />
            </div>
            <AmountsField language={user.homeLanguage} />
            <GroupingField language={user.homeLanguage} />
            <EmojiField language={user.homeLanguage} />
            <PhotoField hint={say(LISTS.photoHint)} />
          </FormDialog>
        }
      />

      <ListDirectory lists={summaries} />
    </>
  );
}
