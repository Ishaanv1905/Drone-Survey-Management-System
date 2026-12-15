import { describe, expect, it } from "vitest";
import {
  createFlightProfile,
  createProjection,
  distanceBetween,
  homeOf,
  planSurvey,
  preflightChecks,
  signalAt,
  stateAt,
} from "../src/index.js";

const home = { latitude: 12.97, longitude: 77.59 };
const projection = createProjection(home);
const at = (x, y) => projection.toPosition({ x, y });

// 240 m to the first waypoint, 800 m of survey, then straight back.
const flight = {
  home,
  waypoints: [at(240, 0), at(240, 400), at(0, 400), at(0, 240)],
  altitude: 60,
  overlapPercent: 70,
};
const profile = createFlightProfile(flight);

describe("createFlightProfile", () => {
  it("adds up every part of the flight", () => {
    // arm 10, climb 60/3, go 240/12, survey 800/8, return 240/12, descend 60/2
    expect(profile.durationSeconds).toBeCloseTo(10 + 20 + 20 + 100 + 20 + 30, 1);
    expect(profile.surveySeconds).toBeCloseTo(100, 1);
    expect(profile.distanceMeters).toBeCloseTo(1280, 0);
    expect(profile.farthestMeters).toBeCloseTo(Math.hypot(240, 400), 0);
    expect(profile.batteryUsed).toBeGreaterThan(5);
    expect(profile.batteryUsed).toBeLessThan(15);
  });

  it("takes longer and uses more battery for a longer route", () => {
    const longer = createFlightProfile({
      ...flight,
      waypoints: [...flight.waypoints, at(900, 240)],
    });
    expect(longer.durationSeconds).toBeGreaterThan(profile.durationSeconds);
    expect(longer.batteryUsed).toBeGreaterThan(profile.batteryUsed);
  });

  it("flies slower when the camera has to take photos closer together", () => {
    const detailed = createFlightProfile({ ...flight, altitude: 20, overlapPercent: 80 });
    // 4 m between photos, one photo every 2 seconds.
    expect(detailed.legs.find(({ phase }) => phase === "IN_PROGRESS").speed).toBeCloseTo(2);
  });

  it("works for a drone that is already at the first waypoint", () => {
    const parked = createFlightProfile({ ...flight, home: flight.waypoints[0] });
    expect(Number.isFinite(parked.durationSeconds)).toBe(true);
    expect(stateAt(parked, 35).phase).toBe("IN_PROGRESS");
  });
});

describe("stateAt", () => {
  it.each([
    [0, "ARMED", 0],
    [20, "TAKEOFF", 0],
    [100, "IN_PROGRESS", 50],
    [155, "RETURNING", 100],
    [185, "RETURNING", 100],
    [999, "COMPLETED", 100],
  ])("after %i s the mission is %s with %i%% surveyed", (seconds, phase, progressPercent) => {
    const state = stateAt(profile, seconds);
    expect(state.phase).toBe(phase);
    expect(Math.abs(state.progressPercent - progressPercent)).toBeLessThanOrEqual(1);
  });

  it("climbs, holds its altitude and lands at home", () => {
    expect(stateAt(profile, 20).altitude).toBeCloseTo(30);
    expect(stateAt(profile, 100).altitude).toBe(60);
    expect(stateAt(profile, 185).altitude).toBeCloseTo(30, 0);
    expect(stateAt(profile, 999)).toMatchObject({ ...home, altitude: 0, speed: 0 });
  });

  it("has landed at the very end of any flight, whatever the rounding", () => {
    for (let i = 1; i <= 300; i++) {
      const boundary = [at(i / 7, 3), at(200 + i * 1.37, i / 3), at(150, 180 + i * 0.73)];
      const { waypoints } = planSurvey({ ...flight, boundary, areaType: "GRID" });
      const random = createFlightProfile({ ...flight, waypoints });
      const { durationSeconds } = random;
      expect(stateAt(random, durationSeconds).phase).toBe("COMPLETED");
      expect(stateAt(random, durationSeconds - Number.EPSILON * 1000).phase).toMatch(
        /RETURNING|COMPLETED/,
      );
      expect(stateAt(random, durationSeconds - 1)).toMatchObject({
        phase: "RETURNING",
        progressPercent: 100,
      });
    }
  });

  it("moves smoothly, never faster than its speed, and only ever uses battery", () => {
    let previous = stateAt(profile, 0);
    for (let seconds = 1; seconds <= profile.durationSeconds + 1; seconds++) {
      const state = stateAt(profile, seconds);
      expect(distanceBetween(previous, state)).toBeLessThanOrEqual(12.01);
      expect(state.batteryUsed).toBeGreaterThanOrEqual(previous.batteryUsed);
      expect(state.progressPercent).toBeGreaterThanOrEqual(previous.progressPercent);
      previous = state;
    }
    expect(previous.batteryUsed).toBeCloseTo(profile.batteryUsed);
  });
});

describe("preflightChecks", () => {
  const failed = (...args) =>
    preflightChecks(...args)
      .filter(({ ok }) => !ok)
      .map(({ id, message }) => `${id}: ${message}`);

  it("needs the battery for the flight plus a reserve of 20%", () => {
    const needed = Math.ceil(profile.batteryUsed) + 20;
    expect(failed(profile, needed)).toEqual([]);
    expect(failed(profile, needed - 1)[0]).toMatch(`needs ${needed}% battery`);
  });

  it("says so when no battery could be large enough", () => {
    const boundary = [at(0, 0), at(1500, 0), at(1500, 1500), at(0, 1500)];
    const { waypoints } = planSurvey({ ...flight, boundary, areaType: "GRID" });
    expect(failed(createFlightProfile({ ...flight, waypoints }), 100)).toEqual([
      expect.stringMatching(/more than a full battery/),
    ]);
  });

  it("keeps the drone within radio range", () => {
    const far = createFlightProfile({ ...flight, waypoints: [at(5200, 0), at(5300, 0)] });
    expect(failed(far, 100)[0]).toMatch(/range: The area is 5.3 km from the drone/);
  });
});

describe("signalAt", () => {
  it("gets weaker with distance", () => {
    expect([0, 2500, 5000, 50_000].map(signalAt)).toEqual([100, 70, 40, 0]);
  });
});

describe("homeOf", () => {
  it("is where the drone is parked, or the start of the route if unknown", () => {
    expect(homeOf({ ...home, name: "Alpha" }, flight.waypoints)).toEqual(home);
    expect(homeOf({ latitude: null, longitude: null }, flight.waypoints)).toEqual(
      flight.waypoints[0],
    );
  });
});
