"use client";

import { startTransition, useOptimistic } from "react";
import { setHomeModule } from "@/app/actions/modules";
import { useLanguage } from "@/components/language-provider";
import { navItemsFor, type NavItem } from "@/components/nav-items";
import { MODULES, PART_OF, type ModuleKey } from "@/lib/modules";
import { sayIn } from "@/lib/copy/say";
import { MODULE_HINTS, MODULE_NAMES } from "@/lib/copy/modules";

/**
 * One switch per module, each its own press rather than part of the home's form: the tab
 * bar under it changes as it is pressed, which is the whole explanation of what it does.
 * A press says what it means (`on`), so the same one twice lands in the same place.
 */
export function ModuleSwitches({ homeId, off: stored }: { homeId: string; off: ModuleKey[] }) {
  const language = useLanguage();
  const say = sayIn(language);
  const icons = new Map<string, NavItem["icon"]>(navItemsFor(language).map((item) => [item.key, item.icon]));
  const [off, show] = useOptimistic(stored, (now, press: { key: ModuleKey; on: boolean }) =>
    press.on ? now.filter((key) => key !== press.key) : [...now, press.key],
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
      {MODULES.map((key) => {
        // A part is offered only while the whole is on, set in under it.
        const whole = PART_OF[key];
        if (whole && off.includes(whole)) return null;
        const active = !off.includes(key);
        const name = say(MODULE_NAMES[key]);
        const Icon = icons.get(key);
        return (
          <li key={key}>
            <button
              type="button"
              role="switch"
              aria-checked={active}
              aria-label={name}
              data-module={key}
              onClick={() => press(key, !active)}
              className={`press-card flex min-h-16 w-full items-center gap-3 py-2 pr-4 text-left ${whole ? "pl-[4.25rem]" : "pl-4"}`}
            >
              <span
                aria-hidden="true"
                className={`flex shrink-0 items-center justify-center rounded-xl ${whole ? "h-8 w-8" : "h-10 w-10"} ${
                  active ? "accent-tint-bg text-[var(--accent-text)]" : "bg-slate-100 text-slate-400"
                }`}
              >
                {Icon ? <Icon className="h-5 w-5" /> : <span className={active ? "" : "opacity-50 grayscale"}>🫙</span>}
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block font-semibold ${active ? "text-slate-800" : "text-slate-500"}`}>{name}</span>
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
