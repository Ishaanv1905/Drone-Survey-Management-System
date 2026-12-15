import { Server } from "socket.io";
import { idParamsSchema, SOCKET_EVENTS } from "@drone-survey/shared";

const roomOf = (missionId) => `mission:${missionId}`;

// The only place that knows about Socket.IO. Services call these methods and
// stay unaware of how updates reach the dashboards.
export function createRealtime({ config, logger }) {
  const io = new Server({ cors: { origin: config.corsOrigins } });

  io.on("connection", (socket) => {
    logger.debug({ socketId: socket.id }, "Dashboard connected");

    // Every dashboard gets the short updates. The telemetry of a flight only
    // goes to the dashboards that show it, which join a room for that mission.
    const onMission = (event, handler) =>
      socket.on(event, (missionId) => {
        const { success, data } = idParamsSchema.safeParse({ id: missionId });
        if (success) handler(roomOf(data.id));
      });
    onMission(SOCKET_EVENTS.WATCH_MISSION, (room) => socket.join(room));
    onMission(SOCKET_EVENTS.UNWATCH_MISSION, (room) => socket.leave(room));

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
    telemetryRecorded(missionId, samples) {
      io.to(roomOf(missionId)).emit(SOCKET_EVENTS.MISSION_TELEMETRY, { missionId, samples });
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
