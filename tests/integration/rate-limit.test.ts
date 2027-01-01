import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { attemptsAllowed, takeAttempt } from "@/lib/rate-limit";
import { headerStore } from "../helpers/next-mocks";

const from = (ip: string) => headerStore.set("x-vercel-forwarded-for", ip);

describe("takeAttempt", () => {
  it("holds a burst sent at once to the limit, because each is counted first", async () => {
    const burst = await Promise.all(Array.from({ length: 20 }, () => takeAttempt("import", "ida")));
    expect(burst.filter((one) => one.allowed).length).toBeLessThanOrEqual(attemptsAllowed("import"));
  });

  it("allows the limit and no more, and a refused try does not lengthen the wait", async () => {
    for (let i = 0; i < attemptsAllowed("import"); i++) expect(await takeAttempt("import", "ida")).toMatchObject({ allowed: true });
    expect(await takeAttempt("import", "ida")).toMatchObject({ allowed: false, retryAfterMinutes: 15 });
    expect(await prisma.loginAttempt.count()).toBe(attemptsAllowed("import"));
    expect(await takeAttempt("import", "bo")).toMatchObject({ allowed: true });
  });

  it("follows a person from one network to the next, and sign-ups by their address", async () => {
    for (let i = 0; i < 8; i++) {
      from(`198.51.100.${i}`);
      await takeAttempt("import", "ida");
      await takeAttempt("signup", "");
    }
    from("203.0.113.9");
    expect(await takeAttempt("import", "ida")).toMatchObject({ allowed: false });
    expect(await takeAttempt("signup", "")).toMatchObject({ allowed: true });
  });

  it("forgets a try that came to nothing", async () => {
    const one = await takeAttempt("import", "ida");
    if (one.allowed) await one.release();
    expect(await prisma.loginAttempt.count()).toBe(0);
  });
});
