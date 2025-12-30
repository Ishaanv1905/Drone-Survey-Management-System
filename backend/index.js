require("dotenv").config();
// Stores running mission timers in memory
// key = missionId, value = interval timer
const runningMissions = {};

const express = require("express");
const cors = require("cors");
const { PrismaClient } = require("@prisma/client");

const app = express();
const prisma = new PrismaClient({
  datasourceUrl: process.env.DATABASE_URL,
});

function runMission(missionId, droneId, startProgress = 0) {
  let progress = startProgress;

  const interval = setInterval(async () => {
    progress += 10;

    await prisma.mission.update({
      where: { id: missionId },
      data: { progressPercent: progress },
    });

    io.emit("mission_update", {
      missionId,
      progress,
      status: "RUNNING",
    });

    console.log(`Mission ${missionId} progress: ${progress}%`);

    if (progress >= 100) {
      clearInterval(interval);
      delete runningMissions[missionId];

      await prisma.mission.update({
        where: { id: missionId },
        data: {
          status: "COMPLETED",
          endTime: new Date(),
          progressPercent: 100,
        },
      });

      await prisma.drone.update({
        where: { id: droneId },
        data: { status: "AVAILABLE" },
      });

      await prisma.surveyReport.create({
        data: {
          missionId,
          durationSeconds: 300,
          distanceMeters: 1200,
          areaCovered: 900,
        },
      });

      io.emit("mission_update", {
        missionId,
        progress: 100,
        status: "COMPLETED",
      });

      console.log(`Mission ${missionId} completed`);
    }
  }, 5000);

  runningMissions[missionId] = interval;
}


app.use(cors());
app.use(express.json());

// health check
app.get("/", (req, res) => {
  res.send("Backend is running");
});

// get all drones
app.get("/api/drones", async (req, res) => {
  const drones = await prisma.drone.findMany();
  res.json(drones);
});
// Get all missions
app.get("/api/missions", async (req, res) => {
  const missions = await prisma.mission.findMany({
    include: {
      drone: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  res.json(missions);
});

// Create a new mission (USER ACTION)
app.post("/api/missions", async (req, res) => {
  try {
    // 1️⃣ Get data sent by user from request body
    const {
      name,
      droneId,
      areaType,
      altitude,
      overlapPercent,
      waypoints,
    } = req.body;

    // 2️⃣ Basic validation (check required fields)
    if (
      !name ||
      !droneId ||
      !areaType ||
      !altitude ||
      !overlapPercent ||
      !waypoints ||
      waypoints.length === 0
    ) {
      return res.status(400).json({
        error: "Missing required mission data",
      });
    }

    // 3️⃣ Check if the drone exists and is AVAILABLE
    const drone = await prisma.drone.findUnique({
      where: { id: droneId },
    });

    if (!drone) {
      return res.status(404).json({
        error: "Drone not found",
      });
    }

    if (drone.status !== "AVAILABLE") {
      return res.status(400).json({
        error: "Drone is not available for a mission",
      });
    }

    // 4️⃣ Create the mission in database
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

    // 5️⃣ Create waypoints linked to this mission
    const waypointData = waypoints.map((wp) => ({
      latitude: wp.latitude,
      longitude: wp.longitude,
      sequence: wp.sequence,
      missionId: mission.id,
    }));

    await prisma.waypoint.createMany({
      data: waypointData,
    });

    // 6️⃣ Update drone status to IN_MISSION
    await prisma.drone.update({
      where: { id: droneId },
      data: { status: "IN_MISSION" },
    });

    // 7️⃣ Send success response to user
    res.status(201).json({
      message: "Mission created successfully",
      missionId: mission.id,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "Something went wrong while creating mission",
    });
  }
});

// Start a mission (USER clicks "Start Mission")-------------------------------------------------------------
app.post("/api/missions/:id/start", async (req, res) => {
  try {
    // 1️⃣ Get mission ID from URL
    const missionId = parseInt(req.params.id);

    // 2️⃣ Fetch mission from DB
    const mission = await prisma.mission.findUnique({
      where: { id: missionId },
    });

    // 3️⃣ Check if mission exists
    if (!mission) {
      return res.status(404).json({ error: "Mission not found" });
    }

    // 4️⃣ Only PLANNED missions can be started
    if (mission.status !== "PLANNED") {
      return res.status(400).json({
        error: "Mission cannot be started in its current state",
      });
    }

    // 5️⃣ Update mission status to RUNNING
    await prisma.mission.update({
      where: { id: missionId },
      data: {
        status: "RUNNING",
        startTime: new Date(),
      },
    });

    // 6️⃣ Start simulated mission progress
    let progress = 0;

    runMission(missionId, mission.droneId, 0);

    // const interval = setInterval(async () => {
    //   progress += 10;

    //   // Update progress in DB
    //   await prisma.mission.update({
    //     where: { id: missionId },
    //     data: { progressPercent: progress },
    //   });

    //         // Send live update to all connected clients
    //     io.emit("mission_update", {
    //     missionId,
    //     progress,
    //     status: "RUNNING",
    //     });

    //   console.log(`Mission ${missionId} progress: ${progress}%`);

    //   // 7️⃣ Mission completed
    //   if (progress >= 100) {
    //     clearInterval(interval);
    //     delete runningMissions[missionId];

    //     // Mark mission as completed
    //     await prisma.mission.update({
    //       where: { id: missionId },
    //       data: {
    //         status: "COMPLETED",
    //         endTime: new Date(),
    //         progressPercent: 100,
    //       },
    //     });

    //     // Make drone AVAILABLE again
    //     await prisma.drone.update({
    //       where: { id: mission.droneId },
    //       data: { status: "AVAILABLE" },
    //     });

    //     // Create survey report
    //     await prisma.surveyReport.create({
    //       data: {
    //         missionId,
    //         durationSeconds: 300,
    //         distanceMeters: 1200,
    //         areaCovered: 900,
    //       },
    //     });

    //        io.emit("mission_update", {
    //     missionId,
    //     progress: 100,
    //     status: "COMPLETED",
    //     });
    //     console.log(`Mission ${missionId} completed`);
    //   }
    // }, 5000); // every 2 seconds

    // Save interval reference
    runningMissions[missionId] = interval;

    // 8️⃣ Respond to user
    res.json({ message: "Mission started" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to start mission" });
  }
});

// Pause a running mission---------------------------------------------------------------------------------
app.post("/api/missions/:id/pause", async (req, res) => {
  try {
    // 1️⃣ Get mission ID from URL
    const missionId = parseInt(req.params.id);

    // 2️⃣ Fetch mission from DB
    const mission = await prisma.mission.findUnique({
      where: { id: missionId },
    });

    // 3️⃣ Validate mission existence
    if (!mission) {
      return res.status(404).json({ error: "Mission not found" });
    }

    // 4️⃣ Only RUNNING missions can be paused
    if (mission.status !== "RUNNING") {
      return res.status(400).json({
        error: "Only running missions can be paused",
      });
    }

    // 5️⃣ Stop the mission timer
    clearInterval(runningMissions[missionId]);
    delete runningMissions[missionId];

    // 6️⃣ Update mission status to PAUSED
    await prisma.mission.update({
      where: { id: missionId },
      data: { status: "PAUSED" },
    });

    // 7️⃣ Respond to user
    res.json({ message: "Mission paused" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to pause mission" });
  }
});

// Resume a paused mission--------------------------------------------------------------------------------
app.post("/api/missions/:id/resume", async (req, res) => {
  try {
    const missionId = parseInt(req.params.id);

    const mission = await prisma.mission.findUnique({
      where: { id: missionId },
    });

    if (!mission) {
      return res.status(404).json({ error: "Mission not found" });
    }

    // Only PAUSED missions can be resumed
    if (mission.status !== "PAUSED") {
      return res.status(400).json({
        error: "Only paused missions can be resumed",
      });
    }

    // Update status back to RUNNING
    await prisma.mission.update({
      where: { id: missionId },
      data: { status: "RUNNING" },
    });

    // Resume progress from current value
    let progress = mission.progressPercent;

    runMission(missionId, mission.droneId, mission.progressPercent);

    // const interval = setInterval(async () => {
    //   progress += 10;

    //   await prisma.mission.update({
    //     where: { id: missionId },
    //     data: { progressPercent: progress },
    //   });

    //         // Send live update to all connected clients
    //     io.emit("mission_update", {
    //     missionId,
    //     progress,
    //     status: "RUNNING",
    //     });

    //     console.log(`Mission ${missionId} resumed progress: ${progress}%`);

    //   if (progress >= 100) {
    //     clearInterval(interval);
    //     delete runningMissions[missionId];

    //     await prisma.mission.update({
    //       where: { id: missionId },
    //       data: {
    //         status: "COMPLETED",
    //         endTime: new Date(),
    //         progressPercent: 100,
    //       },
    //     });

    //     await prisma.drone.update({
    //       where: { id: mission.droneId },
    //       data: { status: "AVAILABLE" },
    //     });

    //     await prisma.surveyReport.create({
    //       data: {
    //         missionId,
    //         durationSeconds: 300,
    //         distanceMeters: 1200,
    //         areaCovered: 900,
    //       },
    //     });

    //         io.emit("mission_update", {
    //     missionId,
    //     progress: 100,
    //     status: "COMPLETED",
    //     });
    //     console.log(`Mission ${missionId} completed`);
    //   }
    // }, 5000);

    runningMissions[missionId] = interval;

    res.json({ message: "Mission resumed" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to resume mission" });
  }
});

// Abort a mission
app.post("/api/missions/:id/abort", async (req, res) => {
  try {
    const missionId = parseInt(req.params.id);

    const mission = await prisma.mission.findUnique({
      where: { id: missionId },
    });

    if (!mission) {
      return res.status(404).json({ error: "Mission not found" });
    }

    // Cannot abort completed missions
    if (mission.status === "COMPLETED") {
      return res.status(400).json({
        error: "Completed missions cannot be aborted",
      });
    }

    // Stop timer if running
    if (runningMissions[missionId]) {
      clearInterval(runningMissions[missionId]);
      delete runningMissions[missionId];
    }

    // Update mission status
    await prisma.mission.update({
      where: { id: missionId },
      data: {
        status: "ABORTED",
        endTime: new Date(),
      },
    });

    // Free the drone
    await prisma.drone.update({
      where: { id: mission.droneId },
      data: { status: "AVAILABLE" },
    });

    res.json({ message: "Mission aborted" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to abort mission" });
  }
});

const PORT = 3000;
// Import Node's HTTP module
const http = require("http");

// Create an HTTP server using Express app
const server = http.createServer(app);

// Attach Socket.io to the server
const { Server } = require("socket.io");
const io = new Server(server, {
  cors: {
    origin: "*", // allow any frontend for now
  },
});

// Listen for socket connections
io.on("connection", (socket) => {
  console.log("Client connected via WebSocket");

  // When client disconnects
  socket.on("disconnect", () => {
    console.log("Client disconnected");
  });
});

// Start the combined HTTP + WebSocket server
server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
