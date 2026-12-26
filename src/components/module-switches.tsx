"use client";

import { startTransition, useOptimistic } from "react";
import { setHomeModule } from "@/app/actions/modules";
import { useLanguage } from "@/components/language-provider";
import { navItemsFor } from "@/components/nav-items";
import { isModule, type ModuleKey } from "@/lib/modules";
import { sayIn } from "@/lib/copy/say";
import { MODULE_HINTS } from "@/lib/copy/modules";

/**
 * One switch per module, each its own press rather than part of the home's form: the tab
 * bar under it changes as it is pressed, which is the whole explanation of what it does.
 * A press says what it means (`on`), so the same one twice lands in the same place.
 */
export function ModuleSwitches({ homeId, on: stored }: { homeId: string; on: ModuleKey[] }) {
  const language = useLanguage();
  const say = sayIn(language);
  const [on, show] = useOptimistic(stored, (now, press: { key: ModuleKey; on: boolean }) =>
    press.on ? [...now, press.key] : now.filter((key) => key !== press.key),
  );
  const press = (key: ModuleKey, next: boolean) =>
    startTransition(async () => {
      show({ key, on: next });
      const form = new FormData();
      form.set("homeId", homeId);
      form.set("module", key);
      form.set("on", next ? "on" : "off");
      await setHomeModule(form);
    });

  return (
    <ul className="divide-y divide-slate-100">
      {navItemsFor(language).map((item) => {
        const key = item.key;
        if (!isModule(key)) return null;
        const active = on.includes(key);
        const Icon = item.icon;
        return (
          <li key={key}>
            <button
              type="button"
              role="switch"
              aria-checked={active}
              aria-label={item.label}
              data-module={key}
              onClick={() => press(key, !active)}
              className="press-card flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left"
            >
              <span
                aria-hidden="true"
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  active ? "accent-tint-bg text-[var(--accent-text)]" : "bg-slate-100 text-slate-400"
                }`}
              >
                <Icon className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block font-semibold ${active ? "text-slate-800" : "text-slate-500"}`}>{item.label}</span>
                <span className="block truncate text-xs text-slate-500">{say(MODULE_HINTS[key])}</span>
              </span>
              <span
                aria-hidden="true"
                className={`flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors duration-(--dur-quick) ${
                  active ? "bg-[var(--accent)]" : "bg-slate-300"
                }`}
              >
                <span
                  className={`h-6 w-6 rounded-full bg-white shadow-sm transition-[translate] duration-(--dur-base) ease-(--ease-arrive) ${
                    active ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
