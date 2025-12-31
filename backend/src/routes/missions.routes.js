const express = require("express");
const prisma = require("../prisma/client");
const runningMissions = require("../utils/runningMissions");
const runMission = require("../services/missionRunner");

const router = express.Router();

// GET all missions
router.get("/", async (req, res) => {
  const missions = await prisma.mission.findMany({
    include: { drone: true },
    orderBy: { createdAt: "desc" },
  });

  res.json(missions);
});

// CREATE mission
router.post("/", async (req, res) => {
  const { name, droneId, areaType, altitude, overlapPercent, waypoints } =
    req.body;

  if (!name || !droneId || !areaType || !altitude || !overlapPercent || !waypoints?.length) {
    return res.status(400).json({ error: "Missing required fields" });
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
      ...wp,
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

  if (runningMissions[missionId]) {
    clearInterval(runningMissions[missionId]);
    delete runningMissions[missionId];
  }

  await prisma.mission.update({
    where: { id: missionId },
    data: { status: "PAUSED" },
  });
    const mission = await prisma.mission.findUnique({
    where: { id: missionId },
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
  if (!mission || mission.status !== "PAUSED") {
    return res.status(400).json({ error: "Mission cannot be resumed" });
  }

  await prisma.mission.update({
    where: { id: missionId },
    data: { status: "RUNNING" },
  });
  //console.log("REQ.IO =", req.io);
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

  if (runningMissions[missionId]) {
    clearInterval(runningMissions[missionId]);
    delete runningMissions[missionId];
  }

  await prisma.mission.update({
    where: { id: missionId },
    data: { status: "ABORTED", endTime: new Date() },
  });
  req.io.emit("mission_update", {
    missionId,
    status: "ABORTED",
  });
  console.log(`Mission ${missionId} aborted`);
  res.json({ message: "Mission aborted" });
});

module.exports = router;