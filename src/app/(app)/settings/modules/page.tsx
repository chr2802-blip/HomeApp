import { ModuleSwitches } from "@/components/module-switches";
import { Card } from "@/components/ui";
import { isModule } from "@/lib/modules";
import { settingsHome } from "@/lib/settings-home";
import { sayIn } from "@/lib/copy/say";
import { MODULE_COPY } from "@/lib/copy/modules";

/** What this home uses of the app: one switch per module (`src/lib/modules.ts`). */
export default async function SettingsModulesPage() {
  const { user, home } = await settingsHome();
  if (!home) return null;
  const say = sayIn(user.homeLanguage);

  return (
    <section>
      <h2 className="mb-1 text-sm font-semibold text-slate-500 uppercase">{say(MODULE_COPY.heading)}</h2>
      <p className="mb-3 text-sm text-slate-500">{say(MODULE_COPY.hint)}</p>
      <Card padded={false} className="overflow-hidden">
        <ModuleSwitches homeId={home.id} off={home.hiddenModules.filter(isModule)} />
      </Card>
    </section>
  );
}
