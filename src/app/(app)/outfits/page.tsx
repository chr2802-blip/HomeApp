import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { WardrobeFace } from "@/components/wardrobe-face";
import { sayIn } from "@/lib/copy/say";
import { WARDROBE } from "@/lib/copy/wardrobe";
import { DEMO_OUTFITS, demoItem } from "@/lib/wardrobe-demo";

export default async function OutfitsPage() {
  const user = await requireUser();
  const say = sayIn(user.homeLanguage);
  return (
    <div>
      <PageHeader title={say(WARDROBE.outfitsTitle)} description={say(WARDROBE.outfitsIntro)} />
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {DEMO_OUTFITS.map((outfit) => (
          <li key={outfit.id} className="press-card rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
            <div className="grid grid-cols-2 gap-1.5">
              {outfit.items.slice(0, 4).map((id) => {
                const item = demoItem(id);
                return <WardrobeFace key={id} emoji={item.emoji} tint={item.tint} className="aspect-square text-2xl" />;
              })}
            </div>
            <p className="mt-2 truncate px-1 text-sm font-medium">{outfit.name}</p>
            <p className="px-1 pb-1 text-xs text-slate-500">{say(WARDROBE.pieces, { count: outfit.items.length })}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
