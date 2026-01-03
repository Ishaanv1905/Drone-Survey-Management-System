const express = require("express");
const prisma = require("../prisma/client");

const router = express.Router();

// GET all drones
router.get("/", async (req, res) => {
  const drones = await prisma.drone.findMany();
  res.json(drones);
});

// 🔥 THIS MUST EXIST
router.patch("/:id/status", async (req, res) => {
  const droneId = Number(req.params.id);
  const { status } = req.body;

  const allowedStatuses = [
    "AVAILABLE",
    "IN-MISSION",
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
  req.io.emit("drone_update", updatedDrone);
  res.json(updatedDrone);
});

module.exports = router;
