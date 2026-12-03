import type { BabySex } from "@prisma/client";
import { homeDb } from "@/lib/home-db";
import { todayInZone } from "@/lib/time";
import { GrowthView } from "@/components/baby/growth-view";

/**
 * The baby's growth, drawn beside the log, the charts and the milestones on `/baby`
 * (`?tab=growth`): every measurement, and the three charts drawn from them.
 */
export async function GrowthPanel({
  homeId,
  baby,
}: {
  homeId: string;
  baby: { id: string; name: string; bornOn: string | null; sex: BabySex | null };
}) {
  const rows = await homeDb(homeId).babyGrowth.findMany({
    where: { babyId: baby.id },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    select: { id: true, date: true, weightGrams: true, lengthMm: true, headMm: true },
  });
  return <GrowthView rows={rows} sex={baby.sex} bornOn={baby.bornOn} babyName={baby.name} today={todayInZone()} />;
}
