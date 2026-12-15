import { describe, expect, it } from "vitest";
import {
  createDroneSchema,
  createMissionSchema,
  idParamsSchema,
  listMissionsQuerySchema,
  toFieldErrors,
  updateDroneStatusSchema,
} from "../src/index.js";

const mission = {
  name: "Quarry survey",
  droneId: 1,
  areaType: "GRID",
  altitude: 60,
  overlapPercent: 70,
  waypoints: [
    { latitude: 12.97, longitude: 77.59, sequence: 1 },
    { latitude: 12.98, longitude: 77.6, sequence: 2 },
  ],
};

function errorsFor(schema, data) {
  const result = schema.safeParse(data);
  return result.success ? {} : toFieldErrors(result.error);
}

describe("createMissionSchema", () => {
  it("accepts a valid mission and trims its name", () => {
    expect(createMissionSchema.parse({ ...mission, name: "  Quarry  " }).name).toBe("Quarry");
  });

  it.each([
    ["a blank name", { name: "   " }, "name", "Mission name is required"],
    ["no drone", { droneId: 0 }, "droneId", "Select a drone"],
    ["a drone id that is text", { droneId: "1" }, "droneId", "Select a drone"],
    ["an unknown pattern", { areaType: "SPIRAL" }, "areaType", /must be one of GRID/],
    ["a fractional altitude", { altitude: 50.5 }, "altitude", /whole number between 1 and 500/],
    ["an altitude over 500", { altitude: 501 }, "altitude", /whole number between 1 and 500/],
    ["an overlap over 100", { overlapPercent: 101 }, "overlapPercent", /between 0 and 100/],
    ["a single waypoint", { waypoints: mission.waypoints.slice(1) }, "waypoints", /At least 2/],
    [
      "repeated waypoint numbers",
      { waypoints: [mission.waypoints[0], mission.waypoints[0]] },
      "waypoints",
      /must be unique/,
    ],
    [
      "a latitude past the pole",
      { waypoints: [mission.waypoints[0], { latitude: 95, longitude: 0, sequence: 2 }] },
      "waypoints",
      /Latitude must be a number between -90 and 90/,
    ],
  ])("rejects %s", (_case, change, field, message) => {
    expect(errorsFor(createMissionSchema, { ...mission, ...change })[field]).toMatch(message);
  });

  it("reports every invalid field at once", () => {
    const errors = errorsFor(createMissionSchema, {});
    expect(Object.keys(errors).sort()).toEqual(Object.keys(mission).sort());
  });
});

describe("createDroneSchema", () => {
  it("needs only a name and a battery level", () => {
    expect(createDroneSchema.safeParse({ name: "Echo", batteryPercent: 0 }).success).toBe(true);
  });

  it("accepts null for optional fields but still checks their values", () => {
    const drone = { name: "Echo", batteryPercent: 50 };
    expect(errorsFor(createDroneSchema, { ...drone, latitude: null })).toEqual({});
    expect(errorsFor(createDroneSchema, { ...drone, longitude: 181 })).toHaveProperty("longitude");
    expect(errorsFor(createDroneSchema, { ...drone, speed: -1 })).toHaveProperty("speed");
  });
});

describe("updateDroneStatusSchema", () => {
  it("lets an operator choose AVAILABLE or CHARGING, but not IN_MISSION", () => {
    expect(updateDroneStatusSchema.safeParse({ status: "CHARGING" }).success).toBe(true);
    expect(errorsFor(updateDroneStatusSchema, { status: "IN_MISSION" }).status).toMatch(
      /set automatically/,
    );
    expect(errorsFor(updateDroneStatusSchema, {}).status).toMatch(/must be one of/);
  });
});

describe("URL values", () => {
  it("turns text into numbers and fills in defaults", () => {
    expect(idParamsSchema.parse({ id: "42" })).toEqual({ id: 42 });
    expect(listMissionsQuerySchema.parse({})).toEqual({ page: 1, limit: 10 });
    expect(listMissionsQuerySchema.parse({ page: "3", limit: "50" })).toMatchObject({
      page: 3,
      limit: 50,
    });
  });

  it.each(["abc", "0", "-1", "1.5", "99999999999"])("rejects the id %s", (id) => {
    expect(idParamsSchema.safeParse({ id }).success).toBe(false);
  });

  it("limits the page size", () => {
    expect(listMissionsQuerySchema.safeParse({ limit: "101" }).success).toBe(false);
  });
});
