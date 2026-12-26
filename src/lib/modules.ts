/**
 * The parts of the app a household can switch off for itself, one per tab beside Home.
 *
 * What is off is stored (`Home.hiddenModules`), so a home that never chose has everything.
 * Off means hidden and never deleted: the tab, its pages, its tiles and its reminders go,
 * and all of it is there again when it is switched back on. It is no permission — who may
 * do what is `access.ts`' to say.
 */
import { PINNABLE_TABS, tabOf, type PinnableTab } from "./nav-tabs";

export const MODULES = PINNABLE_TABS;
export type ModuleKey = PinnableTab;

export function isModule(value: unknown): value is ModuleKey {
  return typeof value === "string" && (MODULES as readonly string[]).includes(value);
}

/** The modules a home has on, in the tabs' order. Anything unknown in the column is ignored. */
export function modulesOn(hidden: readonly string[] | null | undefined): ModuleKey[] {
  return MODULES.filter((key) => !hidden?.includes(key));
}

/** The column after switching one module: known keys only, each once. */
export function withModule(hidden: readonly string[], key: ModuleKey, on: boolean): ModuleKey[] {
  return MODULES.filter((other) => (other === key ? !on : hidden.includes(other)));
}

/** Whether a page may be drawn: every page outside the modules (Home, Settings…) always. */
export function pathIsOn(pathname: string, on: readonly ModuleKey[]): boolean {
  const tab = tabOf(pathname.split("?")[0]!);
  return !isModule(tab) || on.includes(tab);
}
