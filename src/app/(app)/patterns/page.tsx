import { requireUser } from "@/lib/auth";
import { EmptyState, PageHeader } from "@/components/ui";
import { sayIn } from "@/lib/copy/say";
import { KNITTING } from "@/lib/copy/wardrobe";

export default async function Page() {
  const user = await requireUser();
  const say = sayIn(user.homeLanguage);
  return (
    <div>
      <PageHeader title={say(KNITTING.patternsTitle)} />
      <EmptyState icon="🧶">{say(KNITTING.comingSoon)}</EmptyState>
    </div>
  );
}
