/**
 * The parts of the app a household can switch off for itself: one per tab beside Home, and
 * the pantry, which is a part of the lists.
 *
 * What is off is stored (`Home.hiddenModules`), so a home that never chose has everything.
 * Off means hidden and never deleted: the tab, its pages, its tiles and its reminders go,
 * and all of it is there again when it is switched back on. It is no permission — who may
 * do what is `access.ts`' to say.
 */
import { PINNABLE_TABS, tabOf, type PinnableTab } from "./nav-tabs";

export type ModuleKey = PinnableTab | "pantry";

/** Every module, in the order Settings lists them: a part follows what it is part of. */
export const MODULES: readonly ModuleKey[] = PINNABLE_TABS.flatMap((tab): ModuleKey[] =>
  tab === "lists" ? [tab, "pantry"] : [tab],
);

/** A module that is a part of another, and off whenever that one is. */
export const PART_OF: Partial<Record<ModuleKey, ModuleKey>> = { pantry: "lists" };

export function isModule(value: unknown): value is ModuleKey {
  return typeof value === "string" && (MODULES as readonly string[]).includes(value);
}

/** The modules a home has on, in `MODULES`' order. Anything unknown in the column is ignored. */
export function modulesOn(hidden: readonly string[] | null | undefined): ModuleKey[] {
  const off = (key: ModuleKey | undefined) => key !== undefined && Boolean(hidden?.includes(key));
  return MODULES.filter((key) => !off(key) && !off(PART_OF[key]));
}

/** The column after switching one module: known keys only, each once. A part keeps its own
 *  answer while the whole is off, so it comes back as it was. */
export function withModule(hidden: readonly string[], key: ModuleKey, on: boolean): ModuleKey[] {
  return MODULES.filter((other) => (other === key ? !on : hidden.includes(other)));
}

/** Whether a page may be drawn: every page outside the modules (Home, Settings…) always. */
export function pathIsOn(address: string, on: readonly ModuleKey[]): boolean {
  const pathname = address.split("?")[0]!;
  const key = /^\/pantry(\/|$)/.test(pathname) ? "pantry" : tabOf(pathname);
  return !isModule(key) || on.includes(key);
}
