import { describe, expect, it } from "vitest";
import {
  drainBattery,
  phaseTelemetry,
  positionAt,
  signalStrength,
  surveyTelemetry,
} from "../../src/simulation/flightModel.js";

// An L-shaped route: east, then north.
const route = [
  { latitude: 0, longitude: 0 },
  { latitude: 0, longitude: 10 },
  { latitude: 20, longitude: 10 },
];

describe("positionAt", () => {
  it.each([
    [0, 0, 0],
    [25, 0, 5],
    [50, 0, 10],
    [75, 10, 10],
    [100, 20, 10],
  ])("at %i%% the drone is at %d, %d", (progress, latitude, longitude) => {
    expect(positionAt(route, progress)).toEqual({ latitude, longitude });
  });

  it("stays on the route when progress is out of range", () => {
    expect(positionAt(route, -10)).toEqual({ latitude: 0, longitude: 0 });
    expect(positionAt(route, 150)).toEqual({ latitude: 20, longitude: 10 });
  });

  it("copes with routes too short to fly", () => {
    expect(positionAt([], 50)).toEqual({});
    expect(positionAt([{ latitude: 1, longitude: 2 }], 50)).toEqual({ latitude: 1, longitude: 2 });
  });
});

describe("drainBattery", () => {
  it("uses 45% of the battery over a whole route", () => {
    expect(drainBattery(100, 100)).toBeCloseTo(55);
  });

  it("never goes below the reserve", () => {
    expect(drainBattery(10, 100)).toBe(5);
  });
});

describe("telemetry", () => {
  it("keeps the signal within range", () => {
    for (let progress = 0; progress <= 100; progress++) {
      for (const random of [() => 0, () => 1]) {
        const signal = signalStrength(7, progress, random);
        expect(signal).toBeGreaterThanOrEqual(35);
        expect(signal).toBeLessThanOrEqual(100);
      }
    }
  });

  it("is on the ground while armed and at cruise altitude while surveying", () => {
    expect(phaseTelemetry("ARMED", 60)).toEqual({ speed: 0, altitude: 0 });
    expect(phaseTelemetry("TAKEOFF", 60).altitude).toBe(24);
    expect(phaseTelemetry("IN_PROGRESS", 60).altitude).toBe(60);
  });

  it("combines position, speed and altitude during the survey", () => {
    const telemetry = surveyTelemetry(
      { waypoints: route, cruiseAltitude: 60, progressPercent: 50 },
      () => 1,
    );
    expect(telemetry).toEqual({ latitude: 0, longitude: 10, speed: 16, altitude: 60 });
  });
});
