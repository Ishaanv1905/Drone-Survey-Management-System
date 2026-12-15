import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearDatabase, startTestServer } from "../helpers/testServer.js";

describe("GET /api/analytics", () => {
  let server;
  beforeAll(async () => {
    server = await startTestServer();
  });
  beforeEach(() => clearDatabase(server.prisma));
  afterAll(() => server.stop());

  it("returns zeros when there are no missions", async () => {
    const res = await server.api.get("/api/analytics").expect(200);
    expect(res.body).toMatchObject({ completedMissions: 0, totalDistanceMeters: 0 });
    expect(Object.keys(res.body.statusCounts)).toHaveLength(8);
  });

  it("counts every status and adds up the reports", async () => {
    const { id: droneId } = await server.createDrone();
    const mission = { name: "M", droneId, areaType: "GRID", altitude: 60, overlapPercent: 70 };
    const report = { durationSeconds: 60, distanceMeters: 500.5, areaCovered: 1000 };
    for (const data of [
      { status: "COMPLETED", report: { create: report } },
      { status: "COMPLETED", report: { create: report } },
      { status: "FAILED" },
    ]) {
      await server.prisma.mission.create({ data: { ...mission, ...data } });
    }

    const res = await server.api.get("/api/analytics").expect(200);
    expect(res.body).toMatchObject({
      completedMissions: 2,
      totalDistanceMeters: 1001,
      totalAreaCovered: 2000,
      totalDurationSeconds: 120,
      statusCounts: { COMPLETED: 2, FAILED: 1, PLANNED: 0 },
    });
  });
});
