const express = require("express");
const prisma = require("../prisma/client");
const runningMissions = require("../utils/runningMissions");
const runMission = require("../services/missionRunner");

const router = express.Router();

// GET all missions with pagination and filtering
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
    const missionId = Number(req.params.id);
    
    // Validate missionId
    if (isNaN(missionId) || missionId <= 0) {
      return res.status(400).json({ error: "Invalid mission ID" });
    }

    console.log(`Fetching mission details for ID: ${missionId}`);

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
      console.log(`Mission ${missionId} not found`);
      return res.status(404).json({ error: "Mission not found" });
    }

    console.log(`Mission ${missionId} found with ${mission.waypoints?.length || 0} waypoints`);
    res.json(mission);
  } catch (error) {
    console.error("Error fetching mission details:", error);
    res.status(500).json({ error: "Failed to fetch mission details", details: error.message });
  }
});

// CREATE mission
router.post("/", async (req, res) => {
  const { name, droneId, areaType, altitude, overlapPercent, waypoints } =
    req.body;

  if (!name || !droneId || !areaType || !altitude || !overlapPercent || !waypoints?.length) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  // Validate waypoints
  if (waypoints.length < 2) {
    return res.status(400).json({ error: "At least 2 waypoints are required" });
  }

  // Validate waypoint data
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
    if (typeof wp.sequence !== "number" || wp.sequence < 1) {
      return res.status(400).json({ error: "Waypoints must have valid sequence numbers starting from 1" });
    }
  }

  // Validate altitude and overlap
  if (altitude < 1 || altitude > 500) {
    return res.status(400).json({ error: "Altitude must be between 1 and 500 meters" });
  }
  if (overlapPercent < 0 || overlapPercent > 100) {
    return res.status(400).json({ error: "Overlap percentage must be between 0 and 100" });
  }

  const drone = await prisma.drone.findUnique({ where: { id: droneId } });

  if (!drone || drone.status !== "AVAILABLE") {
    return res.status(400).json({ error: "Drone not available" });
  }

  const mission = await prisma.mission.create({
    data: {
      name,
      areaType,
      altitude,
      overlapPercent,
      status: "PLANNED",
      droneId,
    },
  });

  await prisma.waypoint.createMany({
    data: waypoints.map((wp) => ({
      latitude: wp.latitude,
      longitude: wp.longitude,
      sequence: wp.sequence,
      missionId: mission.id,
    })),
  });

  await prisma.drone.update({
    where: { id: droneId },
    data: { status: "IN_MISSION" },
  });

  res.json({ message: "Mission created", missionId: mission.id });
});

// START mission
router.post("/:id/start", async (req, res) => {
  const missionId = Number(req.params.id);

  const mission = await prisma.mission.findUnique({ where: { id: missionId } });
  if (!mission || mission.status !== "PLANNED") {
    return res.status(400).json({ error: "Mission cannot be started" });
  }

  await prisma.mission.update({
    where: { id: missionId },
    data: { status: "RUNNING", startTime: new Date() },
  });
  //console.log("REQ.IO =", req.io);
  runMission(req.io, missionId, mission.droneId, 0);

  res.json({ message: "Mission started" });
});

// PAUSE mission
router.post("/:id/pause", async (req, res) => {
  const missionId = Number(req.params.id);

  // Check current mission status to prevent race conditions
  const mission = await prisma.mission.findUnique({ where: { id: missionId } });
  if (!mission) {
    return res.status(404).json({ error: "Mission not found" });
  }
  if (mission.status !== "RUNNING") {
    return res.status(400).json({ error: `Mission cannot be paused. Current status: ${mission.status}` });
  }

  // Atomic operation: clear timer and update DB
  if (runningMissions[missionId]) {
    clearInterval(runningMissions[missionId]);
    delete runningMissions[missionId];
  }

  await prisma.mission.update({
    where: { id: missionId },
    data: { status: "PAUSED" },
  });

  req.io.emit("mission_update", {
    missionId,
    status: "PAUSED",
    progress: mission.progressPercent,
  });

  console.log(`Mission ${missionId} paused`);
  res.json({ message: "Mission paused" });
});

// RESUME mission
router.post("/:id/resume", async (req, res) => {
  const missionId = Number(req.params.id);

  const mission = await prisma.mission.findUnique({ where: { id: missionId } });
  if (!mission) {
    return res.status(404).json({ error: "Mission not found" });
  }
  if (mission.status !== "PAUSED") {
    return res.status(400).json({ error: `Mission cannot be resumed. Current status: ${mission.status}` });
  }

  // Ensure no timer exists before creating new one (race condition protection)
  if (runningMissions[missionId]) {
    clearInterval(runningMissions[missionId]);
    delete runningMissions[missionId];
  }

  await prisma.mission.update({
    where: { id: missionId },
    data: { status: "RUNNING" },
  });

  // Start mission runner (this will create the timer)
  runMission(req.io, missionId, mission.droneId, mission.progressPercent);

  req.io.emit("mission_update", {
    missionId,
    status: "RUNNING",
  });
  console.log(`Mission ${missionId} resumed`);
  res.json({ message: "Mission resumed" });
});

// ABORT mission
router.post("/:id/abort", async (req, res) => {
  const missionId = Number(req.params.id);

  const mission = await prisma.mission.findUnique({ where: { id: missionId } });
  if (!mission) {
    return res.status(404).json({ error: "Mission not found" });
  }

  if (runningMissions[missionId]) {
    clearInterval(runningMissions[missionId]);
    delete runningMissions[missionId];
  }

  await prisma.mission.update({
    where: { id: missionId },
    data: { status: "ABORTED", endTime: new Date() },
  });

  // Free the drone when mission is aborted
  await prisma.drone.update({
    where: { id: mission.droneId },
    data: { status: "AVAILABLE" },
  });

  req.io.emit("mission_update", {
    missionId,
    status: "ABORTED",
  });

  req.io.emit("drone_update", {
    id: mission.droneId,
    status: "AVAILABLE",
  });

  console.log(`Mission ${missionId} aborted`);
  res.json({ message: "Mission aborted" });
});

module.exports = router;