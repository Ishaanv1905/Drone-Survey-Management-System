const express = require("express");
const prisma = require("../prisma/client");
const { ACTIVE_STATES, abortMission } = require("../services/missionRunner");

const router = express.Router();

const DRONE_STATUSES = ["AVAILABLE", "IN_MISSION", "CHARGING"];

// GET all drones with pagination and filtering
router.get("/", async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const status = req.query.status; // Optional filter by status
    const skip = (page - 1) * limit;

    const where = {};
    if (status) {
      if (!DRONE_STATUSES.includes(status)) {
        return res.status(400).json({ error: `status must be one of ${DRONE_STATUSES.join(", ")}` });
      }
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

// CREATE drone
router.post("/", async (req, res) => {
  try {
    const {
      name,
      batteryPercent,
      latitude,
      longitude,
      altitude,
      speed,
      signalStrength,
    } = req.body;

    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ error: "Drone name is required" });
    }

    const battery = Number(batteryPercent);
    if (batteryPercent === "" || batteryPercent == null || !Number.isInteger(battery) || battery < 0 || battery > 100) {
      return res.status(400).json({ error: "Battery percent must be a whole number between 0 and 100" });
    }

    let latValue = null;
    let lngValue = null;
    let altitudeValue = null;
    let speedValue = null;
    let signalValue = 100;

    if (latitude !== undefined && latitude !== null && latitude !== "") {
      latValue = Number(latitude);
      if (Number.isNaN(latValue) || latValue < -90 || latValue > 90) {
        return res.status(400).json({ error: "Latitude must be between -90 and 90" });
      }
    }

    if (longitude !== undefined && longitude !== null && longitude !== "") {
      lngValue = Number(longitude);
      if (Number.isNaN(lngValue) || lngValue < -180 || lngValue > 180) {
        return res.status(400).json({ error: "Longitude must be between -180 and 180" });
      }
    }

    if (altitude !== undefined && altitude !== null && altitude !== "") {
      altitudeValue = Number(altitude);
      if (Number.isNaN(altitudeValue) || altitudeValue < 0) {
        return res.status(400).json({ error: "Altitude must be a non-negative number" });
      }
    }

    if (speed !== undefined && speed !== null && speed !== "") {
      speedValue = Number(speed);
      if (Number.isNaN(speedValue) || speedValue < 0) {
        return res.status(400).json({ error: "Speed must be a non-negative number" });
      }
    }

    if (signalStrength !== undefined && signalStrength !== null && signalStrength !== "") {
      signalValue = Number(signalStrength);
      if (!Number.isInteger(signalValue) || signalValue < 0 || signalValue > 100) {
        return res.status(400).json({ error: "Signal strength must be a whole number between 0 and 100" });
      }
    }

    const createdDrone = await prisma.drone.create({
      data: {
        name: name.trim(),
        status: "AVAILABLE",
        batteryPercent: battery,
        latitude: latValue,
        longitude: lngValue,
        altitude: altitudeValue,
        speed: speedValue,
        signalStrength: signalValue,
      },
    });

    req.io.emit("drone_created", createdDrone);
    res.status(201).json(createdDrone);
  } catch (error) {
    console.error("Error creating drone:", error);
    res.status(500).json({ error: "Failed to create drone" });
  }
});

// UPDATE drone status (operator control: AVAILABLE or CHARGING)
router.patch("/:id/status", async (req, res) => {
  const droneId = Number(req.params.id);
  const { status } = req.body ?? {};

  if (!Number.isInteger(droneId) || droneId <= 0) {
    return res.status(400).json({ error: "Invalid drone ID" });
  }

  if (status === "IN_MISSION") {
    return res
      .status(400)
      .json({ error: "IN_MISSION is set automatically when a mission is planned for the drone" });
  }
  if (!DRONE_STATUSES.includes(status)) {
    return res.status(400).json({ error: "Invalid drone status" });
  }

  const drone = await prisma.drone.findUnique({ where: { id: droneId } });
  if (!drone) {
    return res.status(404).json({ error: "Drone not found" });
  }

  // Taking a drone off its mission (e.g. sending it to charge) aborts or cancels that mission first.
  const assignedMission = await prisma.mission.findFirst({
    where: { droneId, status: { in: ["PLANNED", ...ACTIVE_STATES] } },
  });
  if (assignedMission) {
    await abortMission(
      req.io,
      assignedMission.id,
      `Mission aborted: drone ${droneId} set to ${status} by operator`
    );
  }

  // Applied after the abort so the operator's choice is the final state.
  const updatedDrone = await prisma.drone.update({
    where: { id: droneId },
    data: { status },
  });

  req.io.emit("drone_update", updatedDrone);
  res.json(updatedDrone);
});

module.exports = router;
