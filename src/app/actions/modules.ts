"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { assertHomeAdmin } from "@/lib/access";
import { isModule, withModule } from "@/lib/modules";

/**
 * Switches one module on or off for a home, by its admins. Nothing but the column is
 * written: what the household kept in the module is hidden, and back when it is on again.
 */
export async function setHomeModule(formData: FormData): Promise<void> {
  const user = await requireAdmin();
  const homeId = String(formData.get("homeId") ?? "");
  assertHomeAdmin(user, homeId);

  const key = formData.get("module");
  const to = formData.get("on");
  if (!isModule(key) || (to !== "on" && to !== "off")) return;

  await prisma.$transaction(async (tx) => {
    // Held while it is read and rewritten, so two admins' presses cannot undo each other.
    const [home] = await tx.$queryRaw<{ hiddenModules: string[] }[]>`
      SELECT "hiddenModules" FROM "Home" WHERE "id" = ${homeId} FOR UPDATE`;
    if (!home) return;
    await tx.home.update({ where: { id: homeId }, data: { hiddenModules: withModule(home.hiddenModules ?? [], key, to === "on") } });
  });
  // The tabs are drawn by the app layout, on every page.
  revalidatePath("/", "layout");
}
