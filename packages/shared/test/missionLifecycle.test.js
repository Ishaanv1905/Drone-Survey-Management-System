import { describe, expect, it } from "vitest";
import { ACTIVE_MISSION_STATUSES, canTransition, MISSION_STATUSES } from "../src/index.js";

describe("mission state machine", () => {
  it("allows the normal flight from start to finish", () => {
    const flight = ["PLANNED", "ARMED", "TAKEOFF", "IN_PROGRESS", "RETURNING", "COMPLETED"];
    for (let i = 1; i < flight.length; i++) {
      expect(canTransition(flight[i - 1], flight[i])).toBe(true);
    }
  });

  it("does not allow skipping or going back a phase", () => {
    expect(canTransition("PLANNED", "IN_PROGRESS")).toBe(false);
    expect(canTransition("ARMED", "COMPLETED")).toBe(false);
    expect(canTransition("RETURNING", "IN_PROGRESS")).toBe(false);
  });

  it.each(ACTIVE_MISSION_STATUSES)("can abort or fail while %s", (status) => {
    expect(canTransition(status, "ABORTED")).toBe(true);
    expect(canTransition(status, "FAILED")).toBe(true);
  });

  it("can cancel a planned mission, which cannot fail because it never flew", () => {
    expect(canTransition("PLANNED", "ABORTED")).toBe(true);
    expect(canTransition("PLANNED", "FAILED")).toBe(false);
  });

  it.each(["COMPLETED", "FAILED", "ABORTED"])("never leaves %s", (status) => {
    for (const next of MISSION_STATUSES) expect(canTransition(status, next)).toBe(false);
  });

  it("rejects unknown statuses", () => {
    expect(canTransition("HOVERING", "ARMED")).toBe(false);
  });
});
