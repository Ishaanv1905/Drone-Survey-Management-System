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
      RUNNING: allMissions.filter((m) => m.status === "RUNNING"),
      PAUSED: allMissions.filter((m) => m.status === "PAUSED"),
      COMPLETED: completedMissions,
      ABORTED: allMissions.filter((m) => m.status === "ABORTED"),
    };

    // Calculate statistics
    const statusCounts = {
      PLANNED: missionsByStatus.PLANNED.length,
      RUNNING: missionsByStatus.RUNNING.length,
      PAUSED: missionsByStatus.PAUSED.length,
      COMPLETED: missionsByStatus.COMPLETED.length,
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
