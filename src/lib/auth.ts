import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import type { HomeLanguage, HomeTheme, MemberRole, PlatformRole } from "@prisma/client";
import { prisma } from "./prisma";
import { DEFAULT_THEME } from "./theme";
import { DEFAULT_LANGUAGE } from "./language";
import { readPins, type PinnableTab } from "./nav-tabs";
import { modulesOn, type ModuleKey } from "./modules";
import { readBabyTiles, type BabyTile } from "./baby-tiles";

const COOKIE = "homehub_session";
const MAX_AGE = 60 * 60 * 24 * 30;

function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value) throw new Error("AUTH_SECRET is not set");
  return new TextEncoder().encode(value);
}

export function hashPassword(password: string) {
  return bcrypt.hash(password, 10);
}

export function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

/**
 * The claim that lets a session be ended from the outside.
 *
 * A cookie is a bearer token: whoever holds it is the account for thirty days, and
 * nothing the owner does afterwards used to change that — changing the password left
 * every session already open still working, including the one being changed *because
 * of*. So the cookie names the account's `tokenVersion`, `getCurrentUser` checks it
 * against the stored one, and bumping the column turns every cookie in existence into
 * a cookie for a version nobody has.
 */
export const SESSION_VERSION_CLAIM = "ver";

export async function createSession(userId: string, tokenVersion: number) {
  const token = await new SignJWT({ sub: userId, [SESSION_VERSION_CLAIM]: tokenVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());

  const store = await cookies();
  store.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function destroySession() {
  const store = await cookies();
  store.delete(COOKIE);
}

/** One of the homes somebody belongs to, as the switcher and the checks need it. */
export type Membership = {
  id: string;
  name: string;
  photoId: string | null;
  /** The colour it is dressed in, so a home is recognised in the list before it is read. */
  theme: HomeTheme;
  /** The language it is read in and its imports are stored in. */
  language: HomeLanguage;
  /** Whether it wears the season in its header. */
  seasonal: boolean;
  /** The modules it has switched off, as stored — read through `modulesOn`. */
  hiddenModules: string[];
  role: MemberRole;
};

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: PlatformRole;
  /**
   * Every home this person belongs to, in the order they joined them. This is what
   * says where they may go — `homeId` below only says where they are.
   */
  homes: Membership[];
  /** The home being read right now, drawn from `homes`. */
  homeId: string | null;
  homeName: string | null;
  /** The home's own picture, shown wherever the home is named. */
  homePhotoId: string | null;
  /** Their own picture, shown wherever they are named. */
  photoId: string | null;
  /**
   * The colour that home is dressed in, which the root layout puts on the document so
   * the whole app — sheets and menus included — is wearing it.
   */
  homeTheme: HomeTheme;
  /**
   * The language that home reads the app in, and its imports are read into. Read by
   * `sayIn` and put on the document as `<html lang>` by the root layout, the same way
   * `homeTheme` is.
   */
  homeLanguage: HomeLanguage;
  /** Whether that home has switched on its seasonal touches (`src/lib/season.ts`). */
  homeSeasonal: boolean;
  /**
   * What they may do in that home, or null when it is not one of theirs — which only
   * a super admin, looking into a household they are not in, ever is.
   */
  homeRole: MemberRole | null;
  /** The modules that home has switched on (`src/lib/modules.ts`) — all of them with no home open. */
  modules: ModuleKey[];
  /** The two tabs this person keeps in the tab bar (`readPins`), whichever home is open. */
  navPins: PinnableTab[];
  /** The dashboard's three tiles as stored — `readTiles` against the home's lists on the page. */
  dashboardTiles: string[];
  /** The baby log's tiles in this person's order (`readBabyTiles`). */
  babyTiles: BabyTile[];
};

/**
 * Cached per request: the layout and the page below it both need the session, and
 * without this each render costs a second identical round trip to the database.
 */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (!token) return null;

  let userId: string;
  let version: number;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (typeof payload.sub !== "string") return null;
    userId = payload.sub;
    // A cookie written before this claim existed is a version 0 session, which is what
    // every account starts at — so deploying this does not sign the household out. The
    // first password change after it bumps past 0 and those cookies stop working, which
    // is the whole point.
    const claimed = payload[SESSION_VERSION_CLAIM];
    version = typeof claimed === "number" ? claimed : 0;
  } catch {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      activeHome: { select: { id: true, name: true, photoId: true, theme: true, language: true, seasonal: true, hiddenModules: true } },
      memberships: {
        orderBy: { createdAt: "asc" },
        select: {
          role: true,
          home: { select: { id: true, name: true, photoId: true, theme: true, language: true, seasonal: true, hiddenModules: true } },
        },
      },
    },
  });
  if (!user) return null;
  // The session is for a password this account no longer has. Not an error and not a
  // redirect — simply not a session, the same answer a cookie signed with the wrong
  // secret gets, so the caller sends them to log in as it already does for anyone else.
  if (user.tokenVersion !== version) return null;

  const homes: Membership[] = user.memberships.map((membership) => ({
    ...membership.home,
    role: membership.role,
  }));

  // The stored choice is a preference, not a permission. It stands while it is still
  // one of their homes — or, for a super admin, still a home at all — and otherwise
  // they land in the first one they joined. Nothing is written back: a membership
  // revoked while somebody was reading another home would otherwise wait to surprise
  // them, and a page render is no place to start correcting the database.
  const active =
    homes.find((home) => home.id === user.activeHomeId) ??
    (user.role === "SUPER_ADMIN" ? user.activeHome : null) ??
    homes[0] ??
    null;

  const modules = modulesOn(active?.hiddenModules);

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    homes,
    homeId: active?.id ?? null,
    homeName: active?.name ?? null,
    homePhotoId: active?.photoId ?? null,
    photoId: user.photoId,
    // Somebody between homes, or on a page that belongs to none, gets the app's own
    // colours rather than the last home's.
    homeTheme: active?.theme ?? DEFAULT_THEME,
    // Same fallback, same reason: English is what the app is in before a household has
    // said otherwise.
    homeLanguage: active?.language ?? DEFAULT_LANGUAGE,
    homeSeasonal: active?.seasonal ?? false,
    homeRole: homes.find((home) => home.id === active?.id)?.role ?? null,
    modules,
    navPins: readPins(user.navPins, modules),
    dashboardTiles: user.dashboardTiles,
    babyTiles: readBabyTiles(user.babyTiles),
  };
});

/**
 * The language to write in when there is nobody to ask — `/login`, `global-error`, a
 * page reached before a session exists. A one-liner over the cached `getCurrentUser`
 * rather than a second round trip, and English when it finds nobody, because English is
 * what the app is in before a household has said otherwise.
 */
export async function currentLanguage(): Promise<HomeLanguage> {
  return (await getCurrentUser())?.homeLanguage ?? DEFAULT_LANGUAGE;
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/**
 * A user reading one of their homes. Somebody in no home at all — a super admin before
 * they have looked into one, or a person whose last membership was revoked — is sent to
 * the list of their homes, which is the only page that has anything to tell them.
 */
export async function requireHomeUser(): Promise<SessionUser & { homeId: string }> {
  const user = await requireUser();
  if (!user.homeId) redirect("/homes");
  return user as SessionUser & { homeId: string };
}

export async function requireSuperAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "SUPER_ADMIN") redirect("/dashboard");
  return user;
}

/**
 * Somebody who runs at least one home — the gate on the actions that administer one.
 * Which home is theirs to run is a second question, asked per home by `assertHomeAdmin`
 * against the id the action was given: being an admin of one household says nothing
 * about the next.
 */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "SUPER_ADMIN" && !user.homes.some((home) => home.role === "ADMIN")) {
    redirect("/dashboard");
  }
  return user;
}
