import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { config, middleware } from "@/middleware";
import { TAB_PATHS_BY_KEY } from "@/lib/nav-tabs";

const ask = (path: string, cookie?: string) =>
  middleware(new NextRequest(`https://home.test${path}`, cookie ? { headers: { cookie } } : undefined)).headers.get("location");

describe("middleware", () => {
  it("stands in front of every tab's pages", () => {
    const covered = config.matcher.map((path) => path.replace("/:path*", ""));
    for (const { href, also = [] } of Object.values(TAB_PATHS_BY_KEY)) {
      for (const path of [href, ...also]) {
        expect(covered.some((base) => path === base || path.startsWith(`${base}/`)), path).toBe(true);
      }
    }
  });

  it("sends a visitor with no session to the login page, and lets the rest by", () => {
    expect(ask("/knitting?x=1")).toBe("https://home.test/login");
    expect(ask("/knitting", "homehub_session=x")).toBeNull();
    expect(ask("/patterns/share/receive")).toBeNull();
  });
});
