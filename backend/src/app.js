const express = require("express");
const cors = require("cors");

const droneRoutes = require("./routes/drones.routes");
const missionRoutes = require("./routes/missions.routes");
const analyticsRoutes = require("./routes/analytics.routes");

const app = express();

app.use(cors());
app.use(express.json());

// 🔥 Attach io to req BEFORE routes
app.use((req, res, next) => {
  req.io = req.app.get("io");
  next();
});

// health check
app.get("/", (req, res) => {
  res.send("Backend is running");
});

// routes
app.use("/api/drones", droneRoutes);
app.use("/api/missions", missionRoutes);
app.use("/api/analytics", analyticsRoutes);
module.exports = app;
