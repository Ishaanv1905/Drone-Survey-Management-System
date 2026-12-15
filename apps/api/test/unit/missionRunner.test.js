import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConflictError } from "../../src/lib/errors.js";
import { MissionRunner } from "../../src/simulation/missionRunner.js";

const TIMINGS = {
  armedMs: 100,
  takeoffMs: 100,
  progressTickMs: 10,
  returningMs: 100,
  retryMs: 50,
  stuckAfterMs: 1000,
  stuckCheckMs: 100,
};

// Runs the real runner with a fake database and fake timers, to put it in
// situations that are hard to create with a real server.
describe("MissionRunner", () => {
  let lifecycle;
  let runner;
  const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };

  const statuses = () => lifecycle.transition.mock.calls.map(([, status]) => status);
  const savedProgress = () =>
    lifecycle.recordProgress.mock.calls.map(([, { progressPercent }]) => progressPercent);

  beforeEach(() => {
    vi.useFakeTimers();
    lifecycle = {
      transition: vi.fn(async (id, status) => ({ mission: { id, status } })),
      recordProgress: vi.fn(async () => true),
    };
    const mission = {
      altitude: 60,
      progressPercent: 0,
      waypoints: [
        { latitude: 0, longitude: 0 },
        { latitude: 1, longitude: 1 },
      ],
      drone: { batteryPercent: 90 },
    };
    const prisma = { mission: { findUnique: async () => mission } };
    runner = new MissionRunner({ prisma, lifecycle, logger, timings: TIMINGS });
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
    expect(savedProgress()).toEqual(Array.from({ length: 100 }, (_, i) => i + 1));
  });

  it("waits for a slow save before taking the next step", async () => {
    let saving = 0;
    let mostAtOnce = 0;
    lifecycle.recordProgress.mockImplementation(async () => {
      mostAtOnce = Math.max(mostAtOnce, ++saving);
      await new Promise((resolve) => setTimeout(resolve, 35));
      saving--;
      return true;
    });

    await runner.start(1);
    await vi.advanceTimersByTimeAsync(1000);

    expect(savedProgress().length).toBeGreaterThan(5);
    expect(mostAtOnce).toBe(1);
  });

  it("repeats a failed step without skipping any progress", async () => {
    await runner.start(1);
    await vi.advanceTimersByTimeAsync(225);
    const before = savedProgress().length;

    lifecycle.recordProgress.mockRejectedValueOnce(new Error("connection lost"));
    await vi.advanceTimersByTimeAsync(2000);

    const progress = savedProgress();
    expect(progress).toHaveLength(101);
    expect(progress[before]).toBe(progress[before + 1]);
    expect(statuses().at(-1)).toBe("COMPLETED");
  });

  it("marks the mission as failed when a step keeps failing", async () => {
    lifecycle.recordProgress.mockRejectedValue(new Error("connection lost"));
    await runner.start(1);
    await vi.advanceTimersByTimeAsync(2000);

    expect(statuses()).toEqual(["ARMED", "TAKEOFF", "IN_PROGRESS", "FAILED"]);
  });

  it("marks the mission as failed when a step never finishes", async () => {
    lifecycle.recordProgress.mockReturnValue(new Promise(() => {}));
    await runner.start(1);
    await vi.advanceTimersByTimeAsync(2000);

    expect(statuses().at(-1)).toBe("FAILED");
  });

  it("keeps trying to record a failure until it succeeds", async () => {
    let databaseUp = true;
    lifecycle.transition.mockImplementation(async (id, status) => {
      if (!databaseUp) throw new Error("connection lost");
      return { mission: { id, status } };
    });
    await runner.start(1);
    await vi.advanceTimersByTimeAsync(50);

    databaseUp = false;
    await vi.advanceTimersByTimeAsync(3000);
    databaseUp = true;
    lifecycle.transition.mockClear();
    await vi.advanceTimersByTimeAsync(TIMINGS.stuckCheckMs);

    expect(statuses()).toContain("FAILED");
  });

  it("stops quietly when someone else ended the mission", async () => {
    await runner.start(1);
    lifecycle.transition.mockRejectedValue(new ConflictError("Mission is ABORTED"));
    await vi.advanceTimersByTimeAsync(3000);

    expect(statuses()).toEqual(["ARMED", "TAKEOFF"]);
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
    await vi.advanceTimersByTimeAsync(TIMINGS.armedMs);

    const shutdown = runner.shutdown();
    await vi.advanceTimersByTimeAsync(500);
    await shutdown;

    expect(saved).toBe(true);
    expect(statuses()).toEqual(["ARMED", "TAKEOFF"]);
  });
});
