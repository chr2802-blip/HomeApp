import Link from "next/link";
import { requireHomeUser } from "@/lib/auth";
import { ownDb } from "@/lib/own-db";
import { EmptyState, PageHeader } from "@/components/ui";
import { FormDialog } from "@/components/form-dialog";
import { ItemMenu } from "@/components/item-menu";
import { PhotoThumb } from "@/components/photo";
import { WardrobeFields } from "@/components/wardrobe-fields";
import { createWardrobeItem, deleteWardrobeItem, updateWardrobeItem } from "@/app/actions/wardrobe";
import { sayIn } from "@/lib/copy/say";
import { WARDROBE, WARDROBE_KIND, WARDROBE_OCCASION, WARDROBE_SEASON } from "@/lib/copy/wardrobe";
import { KIND_FACE, WARDROBE_KINDS, formatKroner, readKind } from "@/lib/wardrobe";

/**
 * Every piece of clothing this person owns — theirs, not the home's, so it is read
 * through `ownDb` and looks the same whichever household is on screen.
 */
export default async function WardrobePage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const user = await requireHomeUser();
  const say = sayIn(user.homeLanguage);
  const shown = readKind((await searchParams).kind);

  const pieces = await ownDb(user.id).wardrobeItem.findMany({
    select: { id: true, name: true, kind: true, season: true, occasion: true, price: true, boughtOn: true, photoId: true },
    orderBy: { createdAt: "desc" },
  });
  const total = pieces.reduce((sum, piece) => sum + (piece.price ?? 0), 0);
  const kinds = WARDROBE_KINDS.filter((kind) => pieces.some((piece) => piece.kind === kind));
  const visible = shown ? pieces.filter((piece) => piece.kind === shown) : pieces;

  return (
    <div>
      <PageHeader
        title={say(WARDROBE.clothesTitle)}
        description={
          pieces.length === 0
            ? say(WARDROBE.privateNote)
            : total > 0
              ? say(WARDROBE.summaryWithTotal, { count: pieces.length, total: formatKroner(total, user.homeLanguage) })
              : say(WARDROBE.summary, { count: pieces.length })
        }
      />

      {kinds.length > 1 && (
        <nav className="scrollbar-hidden -mx-4 mb-4 flex gap-2 overflow-x-auto px-4" aria-label={say(WARDROBE.kind)}>
          {[null, ...kinds].map((kind) => {
            const lit = kind === shown;
            return (
              <Link
                key={kind ?? "all"}
                href={kind ? `/wardrobe?kind=${kind}` : "/wardrobe"}
                replace
                scroll={false}
                aria-current={lit ? "page" : undefined}
                className={`press-button flex h-9 shrink-0 items-center rounded-full border px-3 text-sm font-medium ${
                  lit ? "border-[var(--accent)] bg-[var(--accent)] text-white" : "border-slate-300 bg-white text-slate-600"
                }`}
              >
                {kind ? say(WARDROBE_KIND[kind]) : say(WARDROBE.allKinds)}
              </Link>
            );
          })}
        </nav>
      )}

      {pieces.length === 0 ? (
        <EmptyState icon="👗">
          <p className="font-medium text-slate-700">{say(WARDROBE.emptyTitle)}</p>
          <p className="mt-1">{say(WARDROBE.emptyBody)}</p>
        </EmptyState>
      ) : visible.length === 0 ? (
        <EmptyState icon={shown ? KIND_FACE[shown] : "👗"}>{say(WARDROBE.noneOfKind)}</EmptyState>
      ) : (
        <ul className="grid grid-cols-3 gap-2">
          {visible.map((piece) => (
            <li key={piece.id} className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" data-wardrobe-piece>
              <PhotoThumb
                photoId={piece.photoId}
                alt={piece.name}
                emoji={KIND_FACE[piece.kind]}
                className="aspect-[4/5] w-full rounded-none text-3xl"
              />
              <div className="px-2 pt-1.5 pb-2">
                <p className="line-clamp-2 min-h-[2.5em] text-sm leading-tight font-medium text-slate-800">{piece.name}</p>
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {[
                    piece.price !== null ? formatKroner(piece.price, user.homeLanguage) : null,
                    piece.occasion !== "BOTH" ? say(WARDROBE_OCCASION[piece.occasion]) : null,
                    piece.season !== "ALL_YEAR" ? say(WARDROBE_SEASON[piece.season]) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || say(WARDROBE_KIND[piece.kind])}
                </p>
              </div>
              <ItemMenu
                name="id"
                id={piece.id}
                label={piece.name}
                className="absolute top-1 right-1 rounded-full bg-white/85 backdrop-blur-sm"
                editTitle={say(WARDROBE.editPiece)}
                editAction={updateWardrobeItem}
                deleteTitle={say(WARDROBE.deletePiece)}
                deleteMessage={say(WARDROBE.deleteMessage, { name: piece.name })}
                deleteAction={deleteWardrobeItem}
              >
                <WardrobeFields piece={piece} language={user.homeLanguage} idPrefix={`edit-${piece.id}`} />
              </ItemMenu>
            </li>
          ))}
        </ul>
      )}

      <FormDialog
        triggerLabel={say(WARDROBE.newPiece)}
        triggerShape="fab"
        title={say(WARDROBE.newPiece)}
        submitLabel={say(WARDROBE.addPiece)}
        action={createWardrobeItem}
      >
        <WardrobeFields language={user.homeLanguage} idPrefix="new-piece" />
      </FormDialog>
    </div>
  );
}
