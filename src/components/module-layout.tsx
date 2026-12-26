import { requireUser } from "@/lib/auth";
import { canAdministerCurrentHome } from "@/lib/access";
import type { ModuleKey } from "@/lib/modules";
import { ButtonLink, EmptyState, PageHeader } from "@/components/ui";
import { sayIn } from "@/lib/copy/say";
import { APP } from "@/lib/copy/app";
import { MODULE_COPY } from "@/lib/copy/modules";

/**
 * The layout of every page belonging to a module (`tests/unit/modules.test.ts` holds each
 * tab's paths to having one): the page, or — where this home has switched the module off
 * — a word saying so, because an old link or a notification still leads here.
 */
export function moduleLayout(key: ModuleKey) {
  return async function ModuleLayout({ children }: { children: React.ReactNode }) {
    const user = await requireUser();
    if (user.modules.includes(key)) return children;
    const say = sayIn(user.homeLanguage);
    return (
      <>
        <PageHeader title={say(MODULE_COPY.offTitle, { module: say(APP.nav[key]) })} />
        <EmptyState>
          <p>{say(MODULE_COPY.offBody)}</p>
          {canAdministerCurrentHome(user) ? (
            <ButtonLink href="/settings" className="mt-4">
              {say(MODULE_COPY.toSettings)}
            </ButtonLink>
          ) : (
            <ButtonLink href="/dashboard" className="mt-4">
              {say(MODULE_COPY.toHome)}
            </ButtonLink>
          )}
        </EmptyState>
      </>
    );
  };
}
