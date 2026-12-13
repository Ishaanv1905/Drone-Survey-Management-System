const express = require("express");
const prisma = require("../prisma/client");

const router = express.Router();

// GET analytics summary
router.get("/", async (req, res) => {
  try {
    // Get all missions grouped by status
    const allMissions = await prisma.mission.findMany({
      include: {
        drone: true,
        report: true,
      },
    });

    // Only completed missions count for summary metrics
    const completedMissions = allMissions.filter((m) => m.status === "COMPLETED");

    const totalMissions = completedMissions.length;

    const totalDistance = completedMissions.reduce(
      (sum, m) => sum + (m.report?.distanceMeters || 0),
      0
    );

    const totalArea = completedMissions.reduce(
      (sum, m) => sum + (m.report?.areaCovered || 0),
      0
    );

    const totalDuration = completedMissions.reduce(
      (sum, m) => sum + (m.report?.durationSeconds || 0),
      0
    );

    // Group missions by status
    const missionsByStatus = {
      PLANNED: allMissions.filter((m) => m.status === "PLANNED"),
      ARMED: allMissions.filter((m) => m.status === "ARMED"),
      TAKEOFF: allMissions.filter((m) => m.status === "TAKEOFF"),
      IN_PROGRESS: allMissions.filter((m) => m.status === "IN_PROGRESS"),
      RETURNING: allMissions.filter((m) => m.status === "RETURNING"),
      COMPLETED: completedMissions,
      FAILED: allMissions.filter((m) => m.status === "FAILED"),
      ABORTED: allMissions.filter((m) => m.status === "ABORTED"),
    };

    // Calculate statistics
    const statusCounts = {
      PLANNED: missionsByStatus.PLANNED.length,
      ARMED: missionsByStatus.ARMED.length,
      TAKEOFF: missionsByStatus.TAKEOFF.length,
      IN_PROGRESS: missionsByStatus.IN_PROGRESS.length,
      RETURNING: missionsByStatus.RETURNING.length,
      COMPLETED: missionsByStatus.COMPLETED.length,
      FAILED: missionsByStatus.FAILED.length,
      ABORTED: missionsByStatus.ABORTED.length,
    };

    res.json({
      summary: {
        totalMissions,
        totalDistance,
        totalArea,
        totalDuration,
        statusCounts,
      },
      missionsByStatus,
      allMissions,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch analytics" });
  }
});

module.exports = router;
