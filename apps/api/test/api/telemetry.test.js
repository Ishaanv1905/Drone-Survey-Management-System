import { setTimeout as sleep } from "node:timers/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { clearDatabase, HOME, startTestServer } from "../helpers/testServer.js";

const samplesFor = (dashboard, missionId) =>
  dashboard.events
    .filter(({ name, data }) => name === "mission_telemetry" && data.missionId === missionId)
    .flatMap(({ data }) => data.samples);

describe("telemetry", () => {
  let server;
  let drone;
  beforeAll(async () => {
    server = await startTestServer();
  });
  beforeEach(async () => {
    await clearDatabase(server.prisma);
    drone = await server.createDrone({ batteryPercent: 85 });
  });
  afterAll(() => server.stop());

  const getTelemetry = async (id) =>
    (await server.api.get(`/api/missions/${id}/telemetry`).expect(200)).body;

  it("records the whole flight, from launch to landing", async () => {
    const { id } = await server.planMission(drone.id);
    expect(await getTelemetry(id)).toEqual([]);

    await server.startMission(id);
    const mission = await server.waitForStatus(id, "COMPLETED");
    const telemetry = await getTelemetry(id);

    expect(telemetry[0]).toEqual({
      second: 0,
      ...HOME,
      altitude: 0,
      speed: 0,
      batteryPercent: 85,
      signalStrength: 100,
    });
    expect(telemetry.at(-1)).toMatchObject({
      ...HOME,
      second: Math.ceil(mission.flightSeconds),
      altitude: 0,
      batteryPercent: mission.drone.batteryPercent,
    });
    expect(Math.max(...telemetry.map(({ altitude }) => altitude))).toBe(mission.altitude);
  });

  it("is sent live to dashboards that watch the mission, and to no others", async () => {
    const watching = await server.connectDashboard();
    const other = await server.connectDashboard();
    const { id } = await server.planMission(drone.id);
    watching.send("watch_mission", id);
    // Nonsense from a client is ignored.
    other.send("watch_mission", "everything");
    await sleep(200); // time for both messages to arrive

    await server.startMission(id);
    await server.waitForStatus(id, "COMPLETED");

    const recorded = await getTelemetry(id);
    await vi.waitFor(() => expect(samplesFor(watching, id)).toEqual(recorded));
    expect(samplesFor(other, id)).toEqual([]);
    // Both still get the short updates.
    expect(other.events.some(({ name }) => name === "mission_update")).toBe(true);
    watching.close();
    other.close();
  });

  it("answers 404 for a mission that does not exist", () =>
    server.api.get("/api/missions/999/telemetry").expect(404));
});
