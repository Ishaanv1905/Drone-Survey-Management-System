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
    expect(res.body.weekly).toHaveLength(8);
    expect(res.body.byDrone).toEqual([]);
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

  it("groups completed missions by week and by drone", async () => {
    const alpha = await server.createDrone({ name: "Alpha" });
    const beta = await server.createDrone({ name: "Beta" });
    const complete = (droneId, weeksAgo, durationSeconds) =>
      server.prisma.mission.create({
        data: {
          name: "M",
          droneId,
          areaType: "GRID",
          altitude: 60,
          overlapPercent: 70,
          status: "COMPLETED",
          endTime: new Date(Date.now() - weeksAgo * 7 * 24 * 60 * 60 * 1000),
          report: { create: { durationSeconds, distanceMeters: 1, areaCovered: 1000 } },
        },
      });
    await complete(alpha.id, 0, 100);
    await complete(beta.id, 2, 300);
    await complete(beta.id, 2, 300);
    await complete(alpha.id, 20, 100); // too long ago for the weekly chart

    const { weekly, byDrone } = (await server.api.get("/api/analytics").expect(200)).body;
    expect(weekly.map(({ missions }) => missions)).toEqual([0, 0, 0, 0, 0, 2, 0, 1]);
    expect(weekly.map(({ areaCovered }) => areaCovered)).toEqual([0, 0, 0, 0, 0, 2000, 0, 1000]);
    expect(new Date(weekly[0].weekStart).getUTCDay()).toBe(1);
    expect(byDrone).toEqual([
      { id: beta.id, name: "Beta", missions: 2, flightSeconds: 600 },
      { id: alpha.id, name: "Alpha", missions: 2, flightSeconds: 200 },
    ]);
  });
});
