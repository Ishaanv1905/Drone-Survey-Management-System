const express = require("express");
const prisma = require("../prisma/client");
const runningMissions = require("../utils/runningMissions");

const router = express.Router();

// GET all drones with pagination and filtering
router.get("/", async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const status = req.query.status; // Optional filter by status
    const skip = (page - 1) * limit;

    const where = {};
    if (status) {
      where.status = status;
    }

    const [drones, total] = await Promise.all([
      prisma.drone.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.drone.count({ where }),
    ]);

    res.json({
      drones,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Error fetching drones:", error);
    res.status(500).json({ error: "Failed to fetch drones" });
  }
});

// 🔥 THIS MUST EXIST
router.patch("/:id/status", async (req, res) => {
  const droneId = Number(req.params.id);
  const { status } = req.body;

  const allowedStatuses = [
    "AVAILABLE",
    "IN_MISSION",
    "CHARGING",
  ];

  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({ error: "Invalid drone status" });
  }

  const drone = await prisma.drone.findUnique({
    where: { id: droneId },
  });

  if (!drone) {
    return res.status(404).json({ error: "Drone not found" });
  }

  const updatedDrone = await prisma.drone.update({
    where: { id: droneId },
    data: { status },
  });

  // If drone status changes to CHARGING or becomes unavailable during a mission, abort the mission
  if (status === "CHARGING" || status === "AVAILABLE") {
    const activeMission = await prisma.mission.findFirst({
      where: {
        droneId: droneId,
        status: { in: ["RUNNING", "PAUSED"] },
      },
    });

    if (activeMission) {
      // Abort the mission
      if (runningMissions[activeMission.id]) {
        clearInterval(runningMissions[activeMission.id]);
        delete runningMissions[activeMission.id];
      }

      await prisma.mission.update({
        where: { id: activeMission.id },
        data: { status: "ABORTED", endTime: new Date() },
      });

      req.io.emit("mission_update", {
        missionId: activeMission.id,
        status: "ABORTED",
      });

      console.log(`Mission ${activeMission.id} aborted due to drone ${droneId} status change to ${status}`);
    }
  }

  req.io.emit("drone_update", updatedDrone);
  res.json(updatedDrone);
});

module.exports = router;
