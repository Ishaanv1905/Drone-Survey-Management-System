import { z } from "zod";
import { AREA_TYPES, DRONE_STATUSES, OPERATOR_DRONE_STATUSES } from "./constants.js";
import { MISSION_STATUSES } from "./missionLifecycle.js";

const oneOf = (label, values) =>
  z.enum(values, { error: `${label} must be one of ${values.join(", ")}` });

// `label` starts the sentence shown to the user, e.g. "Altitude must be ...".
function wholeNumber(label, min, max, unit = "") {
  const error = `${label} must be a whole number between ${min} and ${max}${unit}`;
  return z.int({ error }).min(min, { error }).max(max, { error });
}

function decimal(label, min, max) {
  const error = `${label} must be a number between ${min} and ${max}`;
  return z.number({ error }).min(min, { error }).max(max, { error });
}

function nonNegative(label) {
  const error = `${label} must be zero or more`;
  return z.number({ error }).min(0, { error });
}

function requiredName(label) {
  const error = `${label} is required`;
  return z
    .string({ error })
    .trim()
    .min(1, { error })
    .max(100, { error: `${label} must be 100 characters or fewer` });
}

// IDs are 32-bit integers in the database; a larger number cannot match anything.
const MAX_ID = 2_147_483_647;

const latitude = decimal("Latitude", -90, 90);
const longitude = decimal("Longitude", -180, 180);

function wholeId(number, error) {
  return number.int({ error }).min(1, { error }).max(MAX_ID, { error });
}

/* ---------- Request bodies ---------- */

const positionSchema = z.object({ latitude, longitude });

export const createMissionSchema = z.object({
  name: requiredName("Mission name"),
  droneId: wholeId(z.number({ error: "Select a drone" }), "Select a drone"),
  areaType: oneOf("Area type", AREA_TYPES),
  // 120 m is the usual legal ceiling for drones, for example in India and the EU.
  altitude: wholeNumber("Altitude", 10, 120, " metres"),
  overlapPercent: wholeNumber("Overlap", 0, 90, "%"),
  // The corners of the area to survey, in order. The server plans the route.
  boundary: z
    .array(positionSchema, { error: "Draw the area to survey" })
    .min(3, { error: "Mark at least 3 corners of the area on the map" })
    .max(100, { error: "The area can have at most 100 corners" }),
});

export const createDroneSchema = z.object({
  name: requiredName("Drone name"),
  batteryPercent: wholeNumber("Battery", 0, 100, "%"),
  latitude: latitude.nullish(),
  longitude: longitude.nullish(),
  altitude: nonNegative("Altitude").nullish(),
  speed: nonNegative("Speed").nullish(),
  signalStrength: wholeNumber("Signal strength", 0, 100, "%").nullish(),
});

export const updateDroneStatusSchema = z.object({
  status: z.enum(OPERATOR_DRONE_STATUSES, {
    error: (issue) =>
      issue.input === "IN_MISSION"
        ? "IN_MISSION is set automatically when a mission is planned for the drone"
        : `Status must be one of ${OPERATOR_DRONE_STATUSES.join(", ")}`,
  }),
});

/* ---------- URL parameters and query strings (always strings, so coerced) ---------- */

export const idParamsSchema = z.object({
  id: wholeId(z.coerce.number({ error: "Invalid ID" }), "Invalid ID"),
});

function queryNumber(label, min, max) {
  const error = `${label} must be a whole number between ${min} and ${max}`;
  return z.coerce.number({ error }).int({ error }).min(min, { error }).max(max, { error });
}

const pagination = {
  page: queryNumber("page", 1, 100_000).default(1),
  limit: queryNumber("limit", 1, 100).default(10),
};

export const listMissionsQuerySchema = z.object({
  ...pagination,
  // One status, or several separated by commas.
  status: z
    .string()
    .transform((value) => value.split(","))
    .pipe(z.array(oneOf("status", MISSION_STATUSES)))
    .optional(),
});

export const listDronesQuerySchema = z.object({
  ...pagination,
  status: oneOf("status", DRONE_STATUSES).optional(),
});

/* ---------- Helpers ---------- */

// Turns a Zod error into { fieldName: firstMessage } for showing next to form inputs.
export function toFieldErrors(zodError) {
  const errors = {};
  for (const { path, message } of zodError.issues) errors[path[0]] ??= message;
  return errors;
}
