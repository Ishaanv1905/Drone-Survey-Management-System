import { Server } from "socket.io";
import { SOCKET_EVENTS } from "@drone-survey/shared";

// The only place that knows about Socket.IO. Services call these methods and
// stay unaware of how updates reach the dashboards.
export function createRealtime({ config, logger }) {
  const io = new Server({ cors: { origin: config.corsOrigins } });

  io.on("connection", (socket) => {
    logger.debug({ socketId: socket.id }, "Dashboard connected");
    socket.on("disconnect", (reason) => {
      logger.debug({ socketId: socket.id, reason }, "Dashboard disconnected");
    });
  });

  return {
    attach: (httpServer) => io.attach(httpServer),

    missionUpdated(mission, message) {
      io.emit(SOCKET_EVENTS.MISSION_UPDATE, {
        missionId: mission.id,
        status: mission.status,
        progress: mission.progressPercent,
        flightSeconds: mission.flightSeconds,
        message,
      });
    },
    droneUpdated(drone) {
      io.emit(SOCKET_EVENTS.DRONE_UPDATE, drone);
    },
    droneCreated(drone) {
      io.emit(SOCKET_EVENTS.DRONE_CREATED, drone);
    },

    // Disconnects every client and closes the HTTP server it is attached to.
    close: () => io.close(),
  };
}
