import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { WardrobeFace } from "@/components/wardrobe-face";
import { sayIn } from "@/lib/copy/say";
import { WARDROBE } from "@/lib/copy/wardrobe";
import { DEMO_OUTFITS, DEMO_WEEK, demoItem } from "@/lib/wardrobe-demo";

export default async function OutfitPlanPage() {
  const user = await requireUser();
  const say = sayIn(user.homeLanguage);
  return (
    <div>
      <PageHeader title={say(WARDROBE.planTitle)} />
      <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-sm">
        {DEMO_WEEK.map(({ day, outfit }) => {
          const planned = outfit === null ? null : DEMO_OUTFITS[outfit];
          return (
            <li key={day} className="flex items-center gap-3 px-4 py-3">
              <span className="w-24 shrink-0 text-sm font-medium">{day}</span>
              {planned ? (
                <>
                  <div className="flex -space-x-2">
                    {planned.items.slice(0, 3).map((id) => {
                      const item = demoItem(id);
                      return <WardrobeFace key={id} emoji={item.emoji} tint={item.tint} className="h-9 w-9 text-lg ring-2 ring-white" />;
                    })}
                  </div>
                  <span className="truncate text-sm text-slate-600">{planned.name}</span>
                </>
              ) : (
                <span className="text-sm text-slate-400">{say(WARDROBE.notPlanned)}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
