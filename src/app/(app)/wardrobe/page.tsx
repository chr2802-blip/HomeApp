import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { WardrobeFace } from "@/components/wardrobe-face";
import { sayIn } from "@/lib/copy/say";
import { WARDROBE } from "@/lib/copy/wardrobe";
import { DEMO_ITEMS, DEMO_KINDS } from "@/lib/wardrobe-demo";

/** Every piece of clothing this person owns — theirs, not the home's. */
export default async function WardrobePage() {
  const user = await requireUser();
  const say = sayIn(user.homeLanguage);
  const total = DEMO_ITEMS.reduce((sum, item) => sum + item.price, 0);
  const kinds = [say(WARDROBE.allKinds), ...DEMO_KINDS];

  return (
    <div>
      <PageHeader
        title={say(WARDROBE.clothesTitle)}
        description={say(WARDROBE.clothesSummary, { count: DEMO_ITEMS.length, total: `${total.toLocaleString("da-DK")} kr` })}
      />
      <div className="scrollbar-hidden -mx-4 mb-4 flex gap-2 overflow-x-auto px-4">
        {kinds.map((kind, index) => (
          <button
            key={kind}
            type="button"
            className={`press-button shrink-0 rounded-full border px-3 py-1.5 text-sm font-medium ${
              index === 0 ? "border-[var(--accent)] bg-[var(--accent)] text-white" : "border-slate-300 bg-white text-slate-600"
            }`}
          >
            {kind}
          </button>
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {DEMO_ITEMS.map((item) => (
          <li key={item.id} className="press-card rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
            <WardrobeFace emoji={item.emoji} tint={item.tint} className="aspect-[4/5] text-5xl" />
            <p className="mt-2 truncate px-1 text-sm font-medium">{item.name}</p>
            <p className="px-1 pb-1 text-xs text-slate-500">
              {item.price ? `${item.price.toLocaleString("da-DK")} kr` : say(WARDROBE.handmade)} ·{" "}
              {item.worn ? say(WARDROBE.worn, { count: item.worn }) : say(WARDROBE.neverWorn)}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
