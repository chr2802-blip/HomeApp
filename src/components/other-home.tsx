import type { HomeLanguage } from "@prisma/client";
import { switchHome } from "@/app/actions/admin";
import { EmptyState } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { SWITCH_TO_FIELD } from "@/lib/other-home";
import { sayIn } from "@/lib/copy/say";
import { HOMES } from "@/lib/copy/homes";

/**
 * What a notification leads to when it is about another of the person's homes than the one
 * open: which home it is, and one press to go there. The home is never switched by the
 * link itself — opening an address should not move somebody.
 */
export function OtherHome({ home, to, language }: { home: { id: string; name: string }; to: string; language: HomeLanguage }) {
  const say = sayIn(language);
  return (
    <EmptyState icon="🏠">
      <p>{say(HOMES.inOtherHome, { home: home.name })}</p>
      <form action={switchHome} className="mt-4">
        <input type="hidden" name="homeId" value={home.id} />
        <input type="hidden" name={SWITCH_TO_FIELD} value={to} />
        <SubmitButton>{say(HOMES.goToHome, { home: home.name })}</SubmitButton>
      </form>
    </EmptyState>
  );
}
