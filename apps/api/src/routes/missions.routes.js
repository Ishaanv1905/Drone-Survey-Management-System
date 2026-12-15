const express = require("express");
const prisma = require("../prisma/client");
const {
  ACTIVE_STATES,
  abortMission,
  isMissionRunning,
  runMission,
} = require("../services/missionRunner");

const router = express.Router();

const AREA_TYPES = ["PERIMETER", "CROSSHATCH", "GRID"];

function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// GET all missions with pagination and filtering
router.get("/", async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const status = req.query.status; // Optional filter by status
    const skip = (page - 1) * limit;

    const where = {};
    if (status) {
      if (status !== "PLANNED" && !ACTIVE_STATES.includes(status) && !["COMPLETED", "FAILED", "ABORTED"].includes(status)) {
        return res.status(400).json({ error: "Invalid status filter" });
      }
      where.status = status;
    }

    const [missions, total] = await Promise.all([
      prisma.mission.findMany({
        where,
        include: { drone: true },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.mission.count({ where }),
    ]);

    res.json({
      missions,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Error fetching missions:", error);
    res.status(500).json({ error: "Failed to fetch missions" });
  }
});

// GET single mission with full details including waypoints
// NOTE: This route must come before POST /:id/* routes to avoid conflicts
router.get("/:id", async (req, res) => {
  try {
    const missionId = parseId(req.params.id);
    if (!missionId) {
      return res.status(400).json({ error: "Invalid mission ID" });
    }

    const mission = await prisma.mission.findUnique({
      where: { id: missionId },
      include: {
        drone: true,
        waypoints: {
          orderBy: { sequence: "asc" },
        },
        report: true,
      },
    });

    if (!mission) {
      return res.status(404).json({ error: "Mission not found" });
    }

    res.json(mission);
  } catch (error) {
    console.error("Error fetching mission details:", error);
    res.status(500).json({ error: "Failed to fetch mission details" });
  }
});

// GET mission logs
router.get("/:id/logs", async (req, res) => {
  try {
    const missionId = parseId(req.params.id);
    if (!missionId) {
      return res.status(400).json({ error: "Invalid mission ID" });
    }

    const logs = await prisma.missionLog.findMany({
      where: { missionId },
      orderBy: { createdAt: "asc" },
    });

    res.json(logs);
  } catch (error) {
    console.error("Error fetching mission logs:", error);
    res.status(500).json({ error: "Failed to fetch mission logs" });
  }
});

// CREATE mission
router.post("/", async (req, res) => {
  const { name, droneId, areaType, altitude, overlapPercent, waypoints } = req.body ?? {};

  if (
    !name ||
    droneId == null ||
    !areaType ||
    altitude == null ||
    overlapPercent == null ||
    !Array.isArray(waypoints)
  ) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  if (typeof name !== "string" || !name.trim()) {
    return res.status(400).json({ error: "Mission name must be a non-empty string" });
  }

  if (!Number.isInteger(droneId) || droneId <= 0) {
    return res.status(400).json({ error: "droneId must be a positive integer" });
  }

  if (!AREA_TYPES.includes(areaType)) {
    return res.status(400).json({ error: `areaType must be one of ${AREA_TYPES.join(", ")}` });
  }

  if (waypoints.length < 2) {
    return res.status(400).json({ error: "At least 2 waypoints are required" });
  }

  for (const wp of waypoints) {
    if (typeof wp.latitude !== "number" || typeof wp.longitude !== "number") {
      return res.status(400).json({ error: "Waypoints must have valid latitude and longitude" });
    }
    if (wp.latitude < -90 || wp.latitude > 90) {
      return res.status(400).json({ error: `Invalid latitude: ${wp.latitude}. Must be between -90 and 90` });
    }
    if (wp.longitude < -180 || wp.longitude > 180) {
      return res.status(400).json({ error: `Invalid longitude: ${wp.longitude}. Must be between -180 and 180` });
    }
    if (!Number.isInteger(wp.sequence) || wp.sequence < 1) {
      return res.status(400).json({ error: "Waypoints must have valid sequence numbers starting from 1" });
    }
  }

  if (!Number.isInteger(altitude) || altitude < 1 || altitude > 500) {
    return res.status(400).json({ error: "Altitude must be a whole number between 1 and 500 meters" });
  }
  if (!Number.isInteger(overlapPercent) || overlapPercent < 0 || overlapPercent > 100) {
    return res.status(400).json({ error: "Overlap percentage must be a whole number between 0 and 100" });
  }

  const drone = await prisma.drone.findUnique({ where: { id: droneId } });
  if (!drone) {
    return res.status(404).json({ error: "Drone not found" });
  }

  // Reserve the drone and create the mission atomically: either everything is
  // written or nothing is, and two requests can never claim the same drone.
  const mission = await prisma.$transaction(async (tx) => {
    const reserved = await tx.drone.updateMany({
      where: { id: droneId, status: "AVAILABLE" },
      data: { status: "IN_MISSION" },
    });
    if (reserved.count === 0) return null;

    const created = await tx.mission.create({
      data: {
        name: name.trim(),
        areaType,
        altitude,
        overlapPercent,
        status: "PLANNED",
        droneId,
        waypoints: {
          create: waypoints.map((wp) => ({
            latitude: wp.latitude,
            longitude: wp.longitude,
            sequence: wp.sequence,
          })),
        },
        logs: {
          create: { fromStatus: null, toStatus: "PLANNED", message: "Mission planned" },
        },
      },
    });

    return created;
  });

  if (!mission) {
    return res.status(409).json({ error: "Drone is not available" });
  }

  const updatedDrone = await prisma.drone.findUnique({ where: { id: droneId } });
  req.io.emit("drone_update", updatedDrone);

  res.status(201).json({ message: "Mission created", missionId: mission.id });
});

// START mission
router.post("/:id/start", async (req, res) => {
  const missionId = parseId(req.params.id);
  if (!missionId) {
    return res.status(400).json({ error: "Invalid mission ID" });
  }

  const mission = await prisma.mission.findUnique({ where: { id: missionId } });
  if (!mission) {
    return res.status(404).json({ error: "Mission not found" });
  }
  if (mission.status !== "PLANNED" || isMissionRunning(missionId)) {
    return res.status(409).json({ error: `Mission cannot be started from status ${mission.status}` });
  }

  runMission(req.io, missionId, mission.droneId, { startFromStatus: "PLANNED" });

  res.json({ message: "Mission started" });
});

// ABORT an active mission, or cancel a PLANNED one. Either way the drone is released.
router.post("/:id/abort", async (req, res) => {
  const missionId = parseId(req.params.id);
  if (!missionId) {
    return res.status(400).json({ error: "Invalid mission ID" });
  }

  const mission = await prisma.mission.findUnique({ where: { id: missionId } });
  if (!mission) {
    return res.status(404).json({ error: "Mission not found" });
  }
  if (mission.status !== "PLANNED" && !ACTIVE_STATES.includes(mission.status)) {
    return res.status(409).json({ error: `Mission is already ${mission.status}` });
  }

  const reason =
    mission.status === "PLANNED" ? "Mission cancelled before launch" : "Mission aborted by user request";
  await abortMission(req.io, missionId, reason);

  res.json({ message: mission.status === "PLANNED" ? "Mission cancelled" : "Mission aborted" });
});

module.exports = router;