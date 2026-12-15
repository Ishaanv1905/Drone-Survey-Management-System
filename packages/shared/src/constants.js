// Values that must match the enums in apps/api/prisma/schema.prisma.

export const DRONE_STATUSES = ["AVAILABLE", "IN_MISSION", "CHARGING"];

// IN_MISSION is only ever set by the system, when a mission reserves the drone.
export const OPERATOR_DRONE_STATUSES = ["AVAILABLE", "CHARGING"];

export const AREA_TYPES = ["GRID", "CROSSHATCH", "PERIMETER"];

// A drone records its telemetry every this many seconds of flight.
export const TELEMETRY_INTERVAL_SECONDS = 2;

// Names of the Socket.IO events.
export const SOCKET_EVENTS = {
  // From the server to every dashboard
  MISSION_UPDATE: "mission_update",
  DRONE_UPDATE: "drone_update",
  DRONE_CREATED: "drone_created",
  // From the server to the dashboards that watch the mission
  MISSION_TELEMETRY: "mission_telemetry",
  // From a dashboard to the server, with the mission's ID
  WATCH_MISSION: "watch_mission",
  UNWATCH_MISSION: "unwatch_mission",
};
