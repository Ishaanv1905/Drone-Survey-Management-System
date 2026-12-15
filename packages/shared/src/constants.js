// Values that must match the enums in apps/api/prisma/schema.prisma.

export const DRONE_STATUSES = ["AVAILABLE", "IN_MISSION", "CHARGING"];

// IN_MISSION is only ever set by the system, when a mission reserves the drone.
export const OPERATOR_DRONE_STATUSES = ["AVAILABLE", "CHARGING"];

export const AREA_TYPES = ["GRID", "CROSSHATCH", "PERIMETER"];

// Names of the Socket.IO events the server sends to dashboards.
export const SOCKET_EVENTS = {
  MISSION_UPDATE: "mission_update",
  DRONE_UPDATE: "drone_update",
  DRONE_CREATED: "drone_created",
};
