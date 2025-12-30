const express = require("express");
const prisma = require("../prisma/client");

const router = express.Router();

// GET all drones
router.get("/", async (req, res) => {
  const drones = await prisma.drone.findMany();
  res.json(drones);
});

module.exports = router;
