import { createFlightProfile, planSurvey, stateAt } from "@drone-survey/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConflictError } from "../../src/lib/errors.js";
import { MissionRunner } from "../../src/simulation/missionRunner.js";

const TIMINGS = { tickMs: 10, retryMs: 50, stuckAfterMs: 1000, stuckCheckMs: 100 };
const SECONDS_PER_TICK = 2;

const FIELD = [
  { latitude: 12.97, longitude: 77.59 },
  { latitude: 12.97, longitude: 77.592 },
  { latitude: 12.971, longitude: 77.592 },
];
const plan = { boundary: FIELD, areaType: "GRID", altitude: 60, overlapPercent: 70 };
const { waypoints } = planSurvey(plan);
const MISSION = {
  ...plan,
  waypoints,
  homeLatitude: 12.969,
  homeLongitude: 77.59,
  startBattery: 90,
  flightSeconds: 0,
  progressPercent: 0,
  status: "PLANNED",
};
const profile = createFlightProfile({
  ...plan,
  waypoints,
  home: { latitude: 12.969, longitude: 77.59 },
});

// Runs the real runner with a fake database and fake timers, to put it in
// situations that are hard to create with a real server.
describe("MissionRunner", () => {
  let lifecycle;
  let runner;
  const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };

  const statuses = () => lifecycle.transition.mock.calls.map(([, status]) => status);
  const savedTimes = () =>
    lifecycle.recordTelemetry.mock.calls.map(([, , { missionData }]) => missionData.flightSeconds);

  beforeEach(() => {
    vi.useFakeTimers();
    lifecycle = {
      transition: vi.fn(async (id, status) => ({ mission: { id, status } })),
      recordTelemetry: vi.fn(async () => {}),
    };
    const prisma = { mission: { findUnique: async () => MISSION } };
    runner = new MissionRunner({
      prisma,
      lifecycle,
      logger,
      simSpeed: (SECONDS_PER_TICK * 1000) / TIMINGS.tickMs,
      timings: TIMINGS,
    });
  });

  afterEach(async () => {
    const shutdown = runner.shutdown();
    await vi.advanceTimersByTimeAsync(1000); // lets a save that is still running finish
    await shutdown;
    vi.useRealTimers();
  });

  it("flies a mission through every phase", async () => {
    await runner.start(1);
    await vi.advanceTimersByTimeAsync(2000);

    expect(statuses()).toEqual(["ARMED", "TAKEOFF", "IN_PROGRESS", "RETURNING", "COMPLETED"]);
    expect(lifecycle.transition.mock.lastCall[2]).toMatchObject({
      missionData: { progressPercent: 100, flightSeconds: profile.durationSeconds },
      droneData: { status: "AVAILABLE", altitude: 0, latitude: 12.969, longitude: 77.59 },
      report: { durationSeconds: Math.round(profile.durationSeconds) },
    });
  });

  it("saves where the flight model says the drone is", async () => {
    await runner.start(1);
    await vi.advanceTimersByTimeAsync(400);

    for (const [, status, { missionData, droneData }] of lifecycle.recordTelemetry.mock.calls) {
      const state = stateAt(profile, missionData.flightSeconds);
      expect(status).toBe(state.phase);
      expect(droneData.latitude).toBeCloseTo(state.latitude, 7);
      expect(droneData.batteryPercent).toBe(Math.round(90 - state.batteryUsed));
    }
    expect(savedTimes().length).toBeGreaterThan(20);
  });

  it("waits for a slow save before taking the next step", async () => {
    let saving = 0;
    let mostAtOnce = 0;
    lifecycle.recordTelemetry.mockImplementation(async () => {
      mostAtOnce = Math.max(mostAtOnce, ++saving);
      await new Promise((resolve) => setTimeout(resolve, 35));
      saving--;
    });

    await runner.start(1);
    await vi.advanceTimersByTimeAsync(1000);

    expect(savedTimes().length).toBeGreaterThan(5);
    expect(mostAtOnce).toBe(1);
  });

  it("repeats a failed step without skipping any of the flight", async () => {
    await runner.start(1);
    await vi.advanceTimersByTimeAsync(25);
    const before = savedTimes().length;

    lifecycle.recordTelemetry.mockRejectedValueOnce(new Error("connection lost"));
    await vi.advanceTimersByTimeAsync(2000);

    const times = savedTimes();
    expect(times[before]).toBe(times[before + 1]);
    expect(times[before + 2] - times[before + 1]).toBe(SECONDS_PER_TICK);
    expect(statuses().at(-1)).toBe("COMPLETED");
  });

  it("marks the mission as failed when a step keeps failing", async () => {
    lifecycle.recordTelemetry.mockRejectedValue(new Error("connection lost"));
    await runner.start(1);
    await vi.advanceTimersByTimeAsync(2000);

    expect(statuses()).toEqual(["ARMED", "FAILED"]);
  });

  it("marks the mission as failed when a step never finishes", async () => {
    lifecycle.recordTelemetry.mockReturnValue(new Promise(() => {}));
    await runner.start(1);
    await vi.advanceTimersByTimeAsync(2000);

    expect(statuses().at(-1)).toBe("FAILED");
  });

  it("keeps trying to record a failure until it succeeds", async () => {
    let attempts = 0;
    lifecycle.recordTelemetry.mockRejectedValue(new Error("connection lost"));
    lifecycle.transition.mockImplementation(async (id, status) => {
      if (status === "FAILED" && ++attempts < 3) throw new Error("connection lost");
      return { mission: { id, status } };
    });
    await runner.start(1);
    await vi.advanceTimersByTimeAsync(5000);

    expect(statuses()).toEqual(["ARMED", "FAILED", "FAILED", "FAILED"]);
  });

  it("flies on when the database comes back in time", async () => {
    await runner.start(1);
    lifecycle.recordTelemetry.mockRejectedValueOnce(new Error("connection lost"));
    lifecycle.recordTelemetry.mockRejectedValueOnce(new Error("connection lost"));
    await vi.advanceTimersByTimeAsync(3000);

    expect(statuses().at(-1)).toBe("COMPLETED");
  });

  it("stops quietly when someone else ended the mission", async () => {
    await runner.start(1);
    lifecycle.recordTelemetry.mockRejectedValue(new ConflictError("Mission is ABORTED"));
    await vi.advanceTimersByTimeAsync(3000);

    expect(lifecycle.recordTelemetry).toHaveBeenCalledOnce();
    expect(statuses()).toEqual(["ARMED"]);
  });

  it("does nothing more after being stopped", async () => {
    await runner.start(1);
    runner.stop(1);
    await vi.advanceTimersByTimeAsync(3000);

    expect(statuses()).toEqual(["ARMED"]);
  });

  it("finishes the step in hand before shutting down", async () => {
    let saved = false;
    lifecycle.transition.mockImplementation(async (id, status) => {
      if (status === "TAKEOFF") {
        await new Promise((resolve) => setTimeout(resolve, 500));
        saved = true;
      }
      return { mission: { id, status } };
    });
    await runner.start(1);
    await vi.advanceTimersByTimeAsync(10 * TIMINGS.tickMs); // past the 10 seconds of arming

    const shutdown = runner.shutdown();
    await vi.advanceTimersByTimeAsync(500);
    await shutdown;

    expect(saved).toBe(true);
    expect(statuses()).toEqual(["ARMED", "TAKEOFF"]);
  });
});
