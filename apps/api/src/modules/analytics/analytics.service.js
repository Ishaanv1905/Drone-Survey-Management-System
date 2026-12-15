import { MISSION_STATUSES } from "@drone-survey/shared";

export function createAnalyticsService({ prisma }) {
  return {
    // PostgreSQL does the counting and summing, so Node never has to load the
    // missions themselves.
    async getSummary() {
      const [byStatus, reports] = await Promise.all([
        prisma.mission.groupBy({ by: ["status"], _count: { _all: true } }),
        prisma.surveyReport.aggregate({
          where: { mission: { status: "COMPLETED" } },
          _sum: { distanceMeters: true, areaCovered: true, durationSeconds: true },
        }),
      ]);

      // groupBy leaves out statuses with no missions, so start every one at 0.
      const statusCounts = Object.fromEntries(MISSION_STATUSES.map((status) => [status, 0]));
      for (const row of byStatus) statusCounts[row.status] = row._count._all;

      return {
        completedMissions: statusCounts.COMPLETED,
        totalDistanceMeters: reports._sum.distanceMeters ?? 0,
        totalAreaCovered: reports._sum.areaCovered ?? 0,
        totalDurationSeconds: reports._sum.durationSeconds ?? 0,
        statusCounts,
      };
    },
  };
}
