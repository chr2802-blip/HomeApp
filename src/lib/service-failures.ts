import { prisma } from "./prisma";

/**
 * The latest failure of an outside service the app calls on its own, kept where the super
 * admin will see it (Admin → System, `/api/health`'s detail).
 *
 * Realtime's broadcasts failed on every write for six weeks in production with nothing
 * but a log line per failure — the lists kept working, at their fallback poll, so nothing
 * on screen said anything was wrong. One row per service, overwritten each time: the
 * question is "is it failing, and how", not a history.
 *
 * Crosses homes on purpose: it is the installation's own health, not a household's.
 */
export const REALTIME_SERVICE = "realtime";

export type ServiceFailureRow = { at: Date; detail: string };

/** Never throws: it is called from the failure path of something already failing. */
export async function recordServiceFailure(service: string, detail: string): Promise<void> {
  const at = new Date();
  const trimmed = detail.slice(0, 500);
  await prisma.serviceFailure
    .upsert({
      where: { service },
      create: { service, at, detail: trimmed },
      update: { at, detail: trimmed },
    })
    .catch(() => {});
}

export async function latestServiceFailure(service: string): Promise<ServiceFailureRow | null> {
  return prisma.serviceFailure.findUnique({ where: { service }, select: { at: true, detail: true } });
}
