import { describe, expect, it } from "vitest";
import { createDemoMissions } from "../../prisma/demoMissions.js";

const now = Date.parse("2026-01-15T12:00:00Z");
const WEEK = 7 * 24 * 60 * 60 * 1000;

describe("createDemoMissions", () => {
  const drones = [1, 2, 3].map((id) => ({ id, latitude: 12.97, longitude: 77.59 }));
  const missions = createDemoMissions(drones, now);

  it("only contains finished flights from the last 8 weeks", () => {
    for (const { startTime, endTime } of missions) {
      expect(startTime < endTime).toBe(true);
      expect(endTime.getTime()).toBeLessThan(now);
      expect(startTime.getTime()).toBeGreaterThan(now - 8 * WEEK);
    }
  });

  it("gives a report to completed missions only", () => {
    const aborted = missions.filter(({ status }) => status === "ABORTED");
    expect(aborted.length).toBeGreaterThan(0);
    expect(aborted.every(({ report }) => report === undefined)).toBe(true);
    expect(
      missions.filter(({ status }) => status === "COMPLETED").every(({ report }) => report),
    ).toBe(true);
  });

  it("never lets one drone fly two missions at once", () => {
    for (const { id } of drones) {
      const flights = missions
        .filter(({ droneId }) => droneId === id)
        .sort((a, b) => a.startTime - b.startTime);
      flights.slice(1).forEach((flight, i) => {
        expect(flight.startTime > flights[i].endTime).toBe(true);
      });
    }
  });
});
