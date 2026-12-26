import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isModule, MODULES, modulesOn, pathIsOn, withModule } from "@/lib/modules";
import { PINNABLE_TABS, readPins, TAB_KEYS, TAB_PATHS_BY_KEY } from "@/lib/nav-tabs";
import { readTiles } from "@/lib/dashboard-tiles";
import { otherHome, switchTarget } from "@/lib/other-home";

describe("a home's modules", () => {
  it("are all on for a home that never chose", () => {
    expect(modulesOn([])).toEqual(MODULES);
    expect(modulesOn(null)).toEqual(MODULES);
  });

  it("leave out what is off, and ignore a module the app does not know", () => {
    expect(modulesOn(["baby", "gone"])).toEqual(MODULES.filter((key) => key !== "baby"));
    expect(isModule("dashboard")).toBe(false);
  });

  it("are switched one at a time, and the same press twice is one press", () => {
    expect(withModule([], "food", false)).toEqual(["food"]);
    expect(withModule(["food"], "food", false)).toEqual(["food"]);
    expect(withModule(["food", "baby", "gone"], "food", true)).toEqual(["baby"]);
  });

  it("switch the pantry off alone, and always with the lists it is part of", () => {
    expect(modulesOn(["pantry"])).toEqual(MODULES.filter((key) => key !== "pantry"));
    expect(modulesOn(["lists"])).not.toContain("pantry");
    // Its own answer is kept meanwhile, so it comes back as it was.
    expect(withModule(["lists", "pantry"], "lists", true)).toEqual(["pantry"]);
    expect(pathIsOn("/pantry", modulesOn(["pantry"]))).toBe(false);
    expect(pathIsOn("/lists", modulesOn(["pantry"]))).toBe(true);
  });

  it("decide which pages may be drawn, and never the ones outside them", () => {
    const on = modulesOn(["lists"]);
    expect(pathIsOn("/pantry", on)).toBe(false);
    expect(pathIsOn("/lists/abc", on)).toBe(false);
    expect(pathIsOn("/recipes?new", on)).toBe(true);
    expect(pathIsOn("/settings", [])).toBe(true);
    expect(pathIsOn("/dashboard", [])).toBe(true);
  });

  /** Without its layout a switched-off module's page would still open from an old link. */
  it("each have a layout on every path of the tab", () => {
    for (const key of TAB_KEYS) {
      if (!isModule(key)) continue;
      const { href, also = [] } = TAB_PATHS_BY_KEY[key];
      for (const path of [href, ...also].filter((path) => path.split("/").length === 2)) {
        const file = `src/app/(app)${path}/layout.tsx`;
        expect(existsSync(file), file).toBe(true);
        expect(readFileSync(file, "utf8")).toContain(`moduleLayout("${path === "/pantry" ? "pantry" : key}")`);
      }
    }
  });
});

describe("what a person chose, in a home with modules off", () => {
  it("gives a pin's place to another tab", () => {
    expect(readPins(["baby", "food"], modulesOn(["baby"]))).toEqual(["food", "lists"]);
  });

  it("has fewer pins than places when too little is on", () => {
    expect(readPins(["baby", "food"], ["tasks"])).toEqual(["tasks"]);
    expect(readPins([], [])).toEqual([]);
    expect(readPins([], PINNABLE_TABS)).toHaveLength(2);
  });

  it("empties a tile whose module is off, and keeps the others' places", () => {
    expect(readTiles(["sleep", "random", "task"], undefined, modulesOn(["baby"]))).toEqual([null, "random", "task"]);
    // Cooking from the pantry needs both halves.
    expect(readTiles(["cook"], undefined, modulesOn(["food"]))[0]).toBeNull();
    expect(readTiles(["cook"], undefined, modulesOn(["pantry"]))[0]).toBeNull();
    expect(readTiles(["cook"], undefined, modulesOn(["lists"]))[0]).toBeNull();
    expect(readTiles(["cook"], undefined, modulesOn([]))[0]).toBe("cook");
  });
});

describe("an address about another home", () => {
  const user = { homeId: "a", homes: [{ id: "a" }, { id: "b" }] } as Parameters<typeof otherHome>[0];

  it("names it only when it is the person's own and not the one open", () => {
    expect(otherHome(user, "b")?.id).toBe("b");
    expect(otherHome(user, "a")).toBeNull();
    expect(otherHome(user, "stranger")).toBeNull();
    expect(otherHome(user, undefined)).toBeNull();
  });

  it("leads on to the recipes and nowhere else", () => {
    expect(switchTarget("/recipes")).toBe("/recipes");
    expect(switchTarget("/recipes/abc1")).toBe("/recipes/abc1");
    for (const bad of [null, "https://evil.example", "//evil.example", "/recipes/../admin", "/settings"])
      expect(switchTarget(bad)).toBe("/dashboard");
  });
});
