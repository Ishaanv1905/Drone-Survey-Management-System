const http = require("http");
const { Server } = require("socket.io");
const app = require("./app");
const prisma = require("./prisma/client");
const { runMission } = require("./services/missionRunner");

const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: "*" },
});

// Attach io to app (NOT to req here)
app.set("io", io);

// Resume missions marked IN_PROGRESS after server restart
async function recoverMissionsOnStartup() {
  try {
    const inProgressMissions = await prisma.mission.findMany({
      where: { status: "IN_PROGRESS" },
    });

    if (inProgressMissions.length > 0) {
      console.log(`Recovering ${inProgressMissions.length} mission(s) in IN_PROGRESS state...`);

      for (const mission of inProgressMissions) {
        runMission(io, mission.id, mission.droneId, {
          startFromStatus: "IN_PROGRESS",
          startProgress: mission.progressPercent,
        });
        console.log(`Resumed mission ${mission.id} from ${mission.progressPercent}% progress`);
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
