import type { Membership, SessionUser } from "./auth";

/** On a notification's address: the home it is about, which may not be the one open. */
export const HOME_PARAM = "home";
/** Where `switchHome` goes afterwards, for a page that asked for the switch. */
export const SWITCH_TO_FIELD = "to";

/** The home an address names, when it is one of the person's own and not the one on screen. */
export function otherHome(user: Pick<SessionUser, "homes" | "homeId">, asked: unknown): Membership | null {
  if (typeof asked !== "string" || asked === user.homeId) return null;
  return user.homes.find((home) => home.id === asked) ?? null;
}

/** The recipes, or one of them — the only places a switch leads on to — and else the dashboard. */
export function switchTarget(asked: unknown): string {
  return typeof asked === "string" && /^\/recipes(\/[a-z0-9]+)?$/i.test(asked) ? asked : "/dashboard";
}
