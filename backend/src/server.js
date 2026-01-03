const http = require("http");
const { Server } = require("socket.io");
const app = require("./app");
const prisma = require("./prisma/client");
const runningMissions = require("./utils/runningMissions");

const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: "*" },
});

// Attach io to app (NOT to req here)
app.set("io", io);

// Cleanup missions stuck in RUNNING state after server restart
async function cleanupStuckMissions() {
  try {
    const stuckMissions = await prisma.mission.findMany({
      where: { status: "RUNNING" },
      include: { drone: true },
    });

    if (stuckMissions.length > 0) {
      console.log(`Found ${stuckMissions.length} mission(s) stuck in RUNNING state. Aborting...`);
      
      for (const mission of stuckMissions) {
        await prisma.mission.update({
          where: { id: mission.id },
          data: { status: "ABORTED", endTime: new Date() },
        });

        // Free the drone
        await prisma.drone.update({
          where: { id: mission.droneId },
          data: { status: "AVAILABLE" },
        });

        io.emit("mission_update", {
          missionId: mission.id,
          status: "ABORTED",
        });

        console.log(`Aborted stuck mission ${mission.id}`);
      }
    }
  } catch (error) {
    console.error("Error cleaning up stuck missions:", error);
  }
}

// Run cleanup on server start
cleanupStuckMissions();

io.on("connection", (socket) => {
  console.log("WebSocket client connected");

  socket.on("disconnect", () => {
    console.log("WebSocket client disconnected");
  });
});

module.exports = { server };
