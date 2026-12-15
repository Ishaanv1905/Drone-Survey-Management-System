import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { clearDatabase, startTestServer } from "../helpers/testServer.js";

describe("/api/drones", () => {
  let server;
  beforeAll(async () => {
    server = await startTestServer();
  });
  beforeEach(() => clearDatabase(server.prisma));
  afterAll(() => server.stop());

  it("creates a drone that is ready to fly", async () => {
    const dashboard = await server.connectDashboard();
    const res = await server.api
      .post("/api/drones")
      .send({ name: " Echo ", batteryPercent: 77 })
      .expect(201);

    expect(res.body).toMatchObject({ name: "Echo", status: "AVAILABLE", signalStrength: 100 });
    await vi.waitFor(() =>
      expect(dashboard.events).toContainEqual({ name: "drone_created", data: res.body }),
    );
    dashboard.close();
  });

  it("explains what is wrong with invalid input", async () => {
    const res = await server.api
      .post("/api/drones")
      .send({ name: "", batteryPercent: 120 })
      .expect(400);

    expect(res.body.error).toBe("Drone name is required");
    expect(res.body.details.map(({ field }) => field)).toEqual(["name", "batteryPercent"]);
  });

  it("lists drones newest first, in pages", async () => {
    for (const name of ["A", "B", "C"]) await server.createDrone({ name });

    const first = await server.api.get("/api/drones?limit=2").expect(200);
    expect(first.body.drones.map(({ name }) => name)).toEqual(["C", "B"]);
    expect(first.body.pagination).toEqual({ page: 1, limit: 2, total: 3, totalPages: 2 });

    const second = await server.api.get("/api/drones?limit=2&page=2").expect(200);
    expect(second.body.drones.map(({ name }) => name)).toEqual(["A"]);
  });

  it("filters by status", async () => {
    await server.createDrone({ name: "Free" });
    await server.createDrone({ name: "Plugged in", status: "CHARGING" });

    const res = await server.api.get("/api/drones?status=CHARGING").expect(200);
    expect(res.body.drones.map(({ name }) => name)).toEqual(["Plugged in"]);
    await server.api.get("/api/drones?status=FLYING").expect(400);
  });

  describe("changing the status", () => {
    it("sends a free drone to charge and back", async () => {
      const { id } = await server.createDrone();
      for (const status of ["CHARGING", "AVAILABLE"]) {
        const res = await server.api.patch(`/api/drones/${id}/status`).send({ status }).expect(200);
        expect(res.body.status).toBe(status);
      }
    });

    it("cannot put a drone IN_MISSION by hand", async () => {
      const { id } = await server.createDrone();
      await server.api.patch(`/api/drones/${id}/status`).send({ status: "IN_MISSION" }).expect(400);
    });

    it("returns 404 for a drone that does not exist", async () => {
      await server.api.patch("/api/drones/999/status").send({ status: "CHARGING" }).expect(404);
    });

    it("cancels the drone's mission and goes straight to the new status", async () => {
      const { id } = await server.createDrone();
      const mission = await server.planMission(id);
      const dashboard = await server.connectDashboard();

      await server.api.patch(`/api/drones/${id}/status`).send({ status: "CHARGING" }).expect(200);

      expect((await server.getMission(mission.id)).status).toBe("ABORTED");
      expect((await server.getDrone(id)).status).toBe("CHARGING");
      await vi.waitFor(() => expect(dashboard.events).toHaveLength(2));
      expect(dashboard.events.map(({ data }) => data.status)).toEqual(["ABORTED", "CHARGING"]);
      dashboard.close();
    });
  });
});
