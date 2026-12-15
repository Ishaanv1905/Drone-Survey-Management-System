import { setTimeout as sleep } from "node:timers/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ACTIVE_MISSION_STATUSES,
  createFlightProfile,
  planSurvey,
  stateAt,
  TELEMETRY_INTERVAL_SECONDS,
} from "@drone-survey/shared";
import { clearDatabase, HOME, startTestServer } from "../helpers/testServer.js";

const missionEvents = (dashboard, missionId) =>
  dashboard.events
    .filter(({ name, data }) => name === "mission_update" && data.missionId === missionId)
    .map(({ data }) => data);

describe("flying a mission", () => {
  let server;
  let drone;
  beforeEach(async () => {
    server = await startTestServer();
    await clearDatabase(server.prisma);
    drone = await server.createDrone({ batteryPercent: 85 });
  });
  afterEach(() => server.stop());

  it("goes from launch to a completed report", async () => {
    const dashboard = await server.connectDashboard();
    const { id } = await server.planMission(drone.id);
    await server.startMission(id);
    const mission = await server.waitForStatus(id, "COMPLETED");

    expect(mission.progressPercent).toBe(100);
    expect(new Date(mission.endTime) > new Date(mission.startTime)).toBe(true);

    // The numbers come from the plan and the flight model, not from the server.
    const { waypoints, stats } = planSurvey(server.missionBody(drone.id));
    const profile = createFlightProfile({ ...mission, home: HOME, waypoints });
    expect(mission.flightSeconds).toBeCloseTo(profile.durationSeconds);
    expect(mission.report).toMatchObject({
      durationSeconds: Math.round(profile.durationSeconds),
      distanceMeters: Math.round(profile.distanceMeters),
      batteryUsedPercent: Math.round(profile.batteryUsed),
      areaCovered: Math.round(stats.areaCovered),
      photoCount: stats.photoCount,
    });
    expect(mission.drone).toMatchObject({
      ...HOME,
      status: "AVAILABLE",
      batteryPercent: Math.round(85 - profile.batteryUsed),
      speed: 0,
      altitude: 0,
    });

    const logs = await server.api.get(`/api/missions/${id}/logs`);
    expect(logs.body.map(({ toStatus }) => toStatus)).toEqual([
      "PLANNED",
      "ARMED",
      "TAKEOFF",
      "IN_PROGRESS",
      "RETURNING",
      "COMPLETED",
    ]);

    await vi.waitFor(() =>
      expect(missionEvents(dashboard, id).at(-1)).toMatchObject({ status: "COMPLETED" }),
    );
    const clock = missionEvents(dashboard, id).map((event) => event.flightSeconds);
    expect(clock.length).toBeGreaterThan(30);
    expect(clock).toEqual(clock.toSorted((a, b) => a - b));
    dashboard.close();
  });

  it("can be aborted in every phase without anything being written afterwards", async () => {
    // Slower than in the other tests, so that even on a very fast computer no
    // phase is over before the abort arrives.
    await server.stop();
    server = await startTestServer({ simSpeed: 250 });
    const dashboard = await server.connectDashboard();

    for (const phase of ACTIVE_MISSION_STATUSES) {
      const { id } = await server.planMission(drone.id);
      await server.startMission(id);
      await server.waitForStatus(id, phase);

      // Sent twice at the same moment: only one of them may win.
      const responses = await Promise.all([
        server.api.post(`/api/missions/${id}/abort`),
        server.api.post(`/api/missions/${id}/abort`),
      ]);
      expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);

      await sleep(50);
      const mission = await server.getMission(id);
      expect(mission.status).toBe("ABORTED");
      expect(mission.drone).toMatchObject({ status: "AVAILABLE", speed: 0, altitude: 0 });
      expect(missionEvents(dashboard, id).at(-1)).toMatchObject({ status: "ABORTED" });
    }
    dashboard.close();
  });

  it("continues after the server restarts", async () => {
    const { id } = await server.planMission(drone.id);
    await server.startMission(id);
    await vi.waitFor(
      async () => expect((await server.getMission(id)).progressPercent).toBeGreaterThan(10),
      { timeout: 5000, interval: 10 },
    );

    await server.stop();
    server = await startTestServer();
    await server.waitForStatus(id, "COMPLETED");

    const logs = await server.api.get(`/api/missions/${id}/logs`);
    const resumed = logs.body.filter(({ message }) =>
      /^Resumed after server restart/.test(message),
    );
    expect(resumed).toHaveLength(1);

    // The recording goes on where it stopped, without a gap.
    const { body: telemetry } = await server.api.get(`/api/missions/${id}/telemetry`);
    const steps = telemetry.slice(1).map(({ second }, i) => second - telemetry[i].second);
    expect(Math.max(...steps)).toBe(TELEMETRY_INTERVAL_SECONDS);
  });

  it("resumes from any phase exactly where it was", async () => {
    const { id } = await server.planMission(drone.id);
    const mission = await server.getMission(id);
    const profile = createFlightProfile({ ...mission, home: HOME });
    await server.stop();

    for (const flightSeconds of [5, 15, profile.durationSeconds - 5]) {
      const { phase } = stateAt(profile, flightSeconds);
      await server.prisma.surveyReport.deleteMany();
      await server.prisma.telemetrySample.deleteMany();
      await server.prisma.mission.update({ where: { id }, data: { status: phase, flightSeconds } });

      server = await startTestServer();
      const { drone: landed } = await server.waitForStatus(id, "COMPLETED");
      expect(landed.status).toBe("AVAILABLE");
      expect(landed.batteryPercent).toBe(Math.round(85 - profile.batteryUsed));
      await server.stop();
    }
  });
});
