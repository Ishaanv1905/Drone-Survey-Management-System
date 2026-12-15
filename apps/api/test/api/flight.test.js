import { setTimeout as sleep } from "node:timers/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearDatabase, startTestServer, WAYPOINTS } from "../helpers/testServer.js";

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
    expect(mission.report).not.toBeNull();
    expect(new Date(mission.endTime) > new Date(mission.startTime)).toBe(true);

    const last = WAYPOINTS.at(-1);
    expect(mission.drone).toMatchObject({
      status: "AVAILABLE",
      batteryPercent: 40,
      speed: 0,
      altitude: 0,
      latitude: last.latitude,
      longitude: last.longitude,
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
    const progress = missionEvents(dashboard, id)
      .filter(({ message }) => !message)
      .map((event) => event.progress);
    expect(progress).toEqual(Array.from({ length: 100 }, (_, i) => i + 1));
    dashboard.close();
  });

  it("can be aborted at any moment without anything being written afterwards", async () => {
    const dashboard = await server.connectDashboard();

    for (const delay of [0, 10, 25, 45, 60, 100, 180, 300]) {
      const { id } = await server.planMission(drone.id);
      await server.startMission(id);
      await sleep(delay);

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
    await vi.waitFor(async () =>
      expect((await server.getMission(id)).progressPercent).toBeGreaterThan(10),
    );

    await server.stop();
    server = await startTestServer();
    await server.waitForStatus(id, "COMPLETED");

    const logs = await server.api.get(`/api/missions/${id}/logs`);
    const resumed = logs.body.filter(({ message }) =>
      /^Resumed after server restart/.test(message),
    );
    expect(resumed).toHaveLength(1);
    expect((await server.getDrone(drone.id)).batteryPercent).toBeLessThan(60);
  });

  it.each(["ARMED", "TAKEOFF", "RETURNING"])("resumes a mission left in %s", async (status) => {
    const { id } = await server.planMission(drone.id);
    await server.prisma.mission.update({
      where: { id },
      data: { status, progressPercent: 95 }, // nearly done, to keep the test short
    });

    await server.stop();
    server = await startTestServer();
    expect((await server.waitForStatus(id, "COMPLETED")).drone.status).toBe("AVAILABLE");
  });
});
