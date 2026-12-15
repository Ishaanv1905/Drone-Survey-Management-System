const http = require("http");
const { Server } = require("socket.io");
const app = require("./app");
const prisma = require("./prisma/client");
const { ACTIVE_STATES, runMission } = require("./services/missionRunner");

const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: "*" },
});

// Attach io to app (NOT to req here)
app.set("io", io);

// Resume missions that were mid-flight when the server stopped
async function recoverMissionsOnStartup() {
  try {
    const activeMissions = await prisma.mission.findMany({
      where: { status: { in: ACTIVE_STATES } },
    });

    if (activeMissions.length > 0) {
      console.log(`Recovering ${activeMissions.length} active mission(s)...`);

      for (const mission of activeMissions) {
        runMission(io, mission.id, mission.droneId, {
          startFromStatus: mission.status,
          startProgress: mission.progressPercent,
        });
        console.log(
          `Resumed mission ${mission.id} from ${mission.status} at ${mission.progressPercent}%`
        );
      }
    }
  } catch (error) {
    console.error("Error recovering missions on startup:", error);
  }
}

// Recover persisted in-progress missions on server start
recoverMissionsOnStartup();

io.on("connection", (socket) => {
  console.log("WebSocket client connected");

  socket.on("disconnect", () => {
    console.log("WebSocket client disconnected");
  });
});

module.exports = { server };
