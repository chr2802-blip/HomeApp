import { homeDb } from "@/lib/home-db";
import { todayInZone } from "@/lib/time";
import { MilestoneTimeline } from "@/components/baby/milestone-timeline";

/**
 * The baby's milestones, drawn beside the log and the charts on `/baby`
 * (`?tab=milestones`). Newest first, the order a family reads a baby book backwards in
 * on a phone: what happened lately is what is being written down.
 */
export async function MilestonesPanel({
  homeId,
  baby,
}: {
  homeId: string;
  baby: { id: string; name: string; bornOn: string | null };
}) {
  const milestones = await homeDb(homeId).babyMilestone.findMany({
    where: { babyId: baby.id },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    select: { id: true, date: true, title: true, note: true, emoji: true, photoId: true, big: true },
  });
  return <MilestoneTimeline milestones={milestones} babyName={baby.name} bornOn={baby.bornOn} today={todayInZone()} />;
}
