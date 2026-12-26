import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { setHomeModule } from "@/app/actions/modules";
import { getCurrentUser } from "@/lib/auth";
import { createHomeWithMembers, createList, createUser, formData, joinHome, signIn } from "../helpers/factories";
import { expectDenied, expectRedirect } from "../helpers/expect";

let ours: Awaited<ReturnType<typeof createHomeWithMembers>>;

beforeEach(async () => {
  ours = await createHomeWithMembers();
});

const press = (module: string, on: string, homeId = ours.home.id) => setHomeModule(formData({ homeId, module, on }));
const hidden = async (id = ours.home.id) =>
  (await prisma.home.findUniqueOrThrow({ where: { id }, select: { hiddenModules: true } })).hiddenModules;

describe("switching a home's modules", () => {
  it("hides one for everybody in the home, deletes nothing, and brings it back", async () => {
    await createList({ homeId: ours.home.id, createdById: ours.member.id });
    await signIn(ours.admin);
    await press("lists", "off");
    await press("baby", "off");
    expect(await hidden()).toEqual(["lists", "baby"]);
    expect(await prisma.list.count()).toBe(1);

    await signIn(ours.member);
    const user = (await getCurrentUser())!;
    expect(user.modules).toEqual(["food", "tasks", "wardrobe", "knitting"]);
    expect(user.navPins).toEqual(["food", "tasks"]);

    await signIn(ours.admin);
    await press("lists", "on");
    expect(await hidden()).toEqual(["baby"]);
  });

  it("belongs to the home, not the person", async () => {
    const theirs = await createHomeWithMembers();
    await joinHome({ userId: ours.admin.id, homeId: theirs.home.id });
    await signIn(ours.admin);
    await press("food", "off");
    expect(await hidden(theirs.home.id)).toEqual([]);
  });

  it("keeps both of two presses made at once", async () => {
    await signIn(ours.admin);
    await Promise.all([press("food", "off"), press("tasks", "off")]);
    expect(await hidden()).toEqual(["food", "tasks"]);
  });

  it("is refused to a member, and to another home's admin", async () => {
    await signIn(ours.member);
    await expectRedirect(() => press("lists", "off"), "/dashboard");
    const theirs = await createHomeWithMembers();
    await joinHome({ userId: theirs.admin.id, homeId: ours.home.id });
    await signIn(theirs.admin);
    await expectDenied(() => press("lists", "off"));
    await signIn(await createUser({ role: "SUPER_ADMIN" }));
    await press("lists", "off", "gone");
    expect(await hidden()).toEqual([]);
  });

  it("ignores a module there is not, and a press that does not say which way", async () => {
    await signIn(ours.admin);
    await press("dashboard", "off");
    await press("lists", "");
    expect(await hidden()).toEqual([]);
  });
});
