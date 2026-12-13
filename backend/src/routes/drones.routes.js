const express = require("express");
const prisma = require("../prisma/client");
const { abortMission } = require("../services/missionRunner");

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

// CREATE drone
router.post("/", async (req, res) => {
  try {
    const {
      name,
      batteryPercent,
      latitude,
      longitude,
      lat,
      lng,
      altitude,
      speed,
      signalStrength,
    } = req.body;

    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ error: "Drone name is required" });
    }

    const battery = Number(batteryPercent);
    if (Number.isNaN(battery) || battery < 0 || battery > 100) {
      return res.status(400).json({ error: "Battery percent must be between 0 and 100" });
    }

    const inputLat = lat ?? latitude;
    const inputLng = lng ?? longitude;

    let latValue = null;
    let lngValue = null;
    let altitudeValue = null;
    let speedValue = null;
    let signalValue = 100;

    if (inputLat !== undefined && inputLat !== null && inputLat !== "") {
      latValue = Number(inputLat);
      if (Number.isNaN(latValue) || latValue < -90 || latValue > 90) {
        return res.status(400).json({ error: "Latitude must be between -90 and 90" });
      }
    }

    if (inputLng !== undefined && inputLng !== null && inputLng !== "") {
      lngValue = Number(inputLng);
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
      if (Number.isNaN(signalValue) || signalValue < 0 || signalValue > 100) {
        return res.status(400).json({ error: "Signal strength must be between 0 and 100" });
      }
    }

    const createdDrone = await prisma.drone.create({
      data: {
        name: name.trim(),
        status: "AVAILABLE",
        batteryPercent: battery,
        lat: latValue,
        lng: lngValue,
        altitude: altitudeValue,
        speed: speedValue,
        signalStrength: signalValue,
        latitude: latValue,
        longitude: lngValue,
      },
    });

    req.io.emit("drone_created", createdDrone);
    res.status(201).json(createdDrone);
  } catch (error) {
    console.error("Error creating drone:", error);
    res.status(500).json({ error: "Failed to create drone" });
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
        status: { in: ["ARMED", "TAKEOFF", "IN_PROGRESS", "RETURNING"] },
      },
    });

    if (activeMission) {
      await abortMission(
        req.io,
        activeMission.id,
        `Mission aborted due to drone ${droneId} status change to ${status}`
      );

      console.log(`Mission ${activeMission.id} aborted due to drone ${droneId} status change to ${status}`);
    }
  }

  req.io.emit("drone_update", updatedDrone);
  res.json(updatedDrone);
});

module.exports = router;
