// The mission state machine: every status, and the statuses it may move to.
//
//   PLANNED -> ARMED -> TAKEOFF -> IN_PROGRESS -> RETURNING -> COMPLETED
//
// Any status before COMPLETED can also end in ABORTED (operator) and any
// status in flight can end in FAILED (system).
const TRANSITIONS = {
  PLANNED: ["ARMED", "ABORTED"],
  ARMED: ["TAKEOFF", "FAILED", "ABORTED"],
  TAKEOFF: ["IN_PROGRESS", "FAILED", "ABORTED"],
  IN_PROGRESS: ["RETURNING", "FAILED", "ABORTED"],
  RETURNING: ["COMPLETED", "FAILED", "ABORTED"],
  COMPLETED: [],
  FAILED: [],
  ABORTED: [],
};

export const MISSION_STATUSES = Object.keys(TRANSITIONS);

// Statuses in which the drone is flying or about to fly.
export const ACTIVE_MISSION_STATUSES = ["ARMED", "TAKEOFF", "IN_PROGRESS", "RETURNING"];

// Statuses in which a mission holds its drone.
export const OPEN_MISSION_STATUSES = ["PLANNED", ...ACTIVE_MISSION_STATUSES];

export function canTransition(from, to) {
  return TRANSITIONS[from]?.includes(to) ?? false;
}
