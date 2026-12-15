import { MISSION_STATUSES } from "@drone-survey/shared";

export function createAnalyticsService({ prisma }) {
  // The last 8 weeks, starting on Mondays. generate_series supplies every week,
  // so that a week without missions shows up as 0 instead of being left out.
  const getWeekly = () => prisma.$queryRaw`
    SELECT
      week AS "weekStart",
      COUNT(r."id")::int AS "missions",
      COALESCE(SUM(r."areaCovered"), 0)::float AS "areaCovered"
    FROM generate_series(
      date_trunc('week', now() AT TIME ZONE 'UTC') - interval '7 weeks',
      date_trunc('week', now() AT TIME ZONE 'UTC'),
      interval '1 week'
    ) AS week
    LEFT JOIN "Mission" m
      ON m."status" = 'COMPLETED' AND m."endTime" >= week AND m."endTime" < week + interval '1 week'
    LEFT JOIN "SurveyReport" r ON r."missionId" = m."id"
    GROUP BY week
    ORDER BY week
  `;

  // The drones that flew the most.
  const getByDrone = () => prisma.$queryRaw`
    SELECT
      d."id",
      d."name",
      COUNT(*)::int AS "missions",
      SUM(r."durationSeconds")::int AS "flightSeconds"
    FROM "SurveyReport" r
    JOIN "Mission" m ON m."id" = r."missionId"
    JOIN "Drone" d ON d."id" = m."droneId"
    WHERE m."status" = 'COMPLETED'
    GROUP BY d."id"
    ORDER BY "flightSeconds" DESC, d."id"
    LIMIT 6
  `;

  return {
    // PostgreSQL does the counting and summing, so Node never has to load the
    // missions themselves.
    async getSummary() {
      const [byStatus, reports, weekly, byDrone] = await Promise.all([
        prisma.mission.groupBy({ by: ["status"], _count: { _all: true } }),
        prisma.surveyReport.aggregate({
          where: { mission: { status: "COMPLETED" } },
          _sum: { distanceMeters: true, areaCovered: true, durationSeconds: true },
        }),
        getWeekly(),
        getByDrone(),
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
        weekly,
        byDrone,
      };
    },
  };
}
