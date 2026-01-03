const express = require("express");
const prisma = require("../prisma/client");

const router = express.Router();

// GET analytics summary
router.get("/", async (req, res) => {
  try {
    // Only completed missions count for analytics
    const completedMissions = await prisma.mission.findMany({
      where: { status: "COMPLETED" },
      include: {
        drone: true,
        report: true,
      },
    });

    const totalMissions = completedMissions.length;

    const totalDistance = completedMissions.reduce(
      (sum, m) => sum + (m.surveyReport?.distanceMeters || 0),
      0
    );

    const totalArea = completedMissions.reduce(
      (sum, m) => sum + (m.surveyReport?.areaCovered || 0),
      0
    );

    const totalDuration = completedMissions.reduce(
      (sum, m) => sum + (m.surveyReport?.durationSeconds || 0),
      0
    );

    res.json({
      summary: {
        totalMissions,
        totalDistance,
        totalArea,
        totalDuration,
      },
      missions: completedMissions,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch analytics" });
  }
});

module.exports = router;
