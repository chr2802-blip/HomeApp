import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { WardrobeFace } from "@/components/wardrobe-face";
import { sayIn } from "@/lib/copy/say";
import { KNITTING } from "@/lib/copy/wardrobe";
import { DEMO_PROJECTS } from "@/lib/wardrobe-demo";

export default async function KnittingPage() {
  const user = await requireUser();
  const say = sayIn(user.homeLanguage);
  return (
    <div>
      <PageHeader title={say(KNITTING.projectsTitle)} />
      <ul className="space-y-3">
        {DEMO_PROJECTS.map((project) => (
          <li key={project.id} className="press-card relative flex items-center gap-3 overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <WardrobeFace emoji={project.emoji} tint={project.tint} className="h-16 w-16 shrink-0" />
            <div className="min-w-0">
              <p className="font-medium">{project.name}</p>
              <p className="truncate text-xs text-slate-500">{project.yarn}</p>
              <p className="text-xs text-slate-500">{say(KNITTING.needles, { size: project.needles })}</p>
            </div>
            <span className="ml-auto text-sm font-semibold text-[var(--accent-text)]">{Math.round(project.progress * 100)} %</span>
            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1 bg-slate-100">
              <span className="block h-full bg-[var(--accent)]" style={{ width: `${project.progress * 100}%` }} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
