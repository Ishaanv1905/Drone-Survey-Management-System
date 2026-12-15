const express = require("express");
const cors = require("cors");

const droneRoutes = require("./routes/drones.routes");
const missionRoutes = require("./routes/missions.routes");
const analyticsRoutes = require("./routes/analytics.routes");

const app = express();

app.use(cors());
app.use(express.json());

// Make the Socket.IO server available to route handlers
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

// Unknown API routes
app.use("/api", (req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

// Malformed JSON bodies and unexpected errors (Express 5 forwards async errors here)
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Request body is not valid JSON" });
  }
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

module.exports = app;
