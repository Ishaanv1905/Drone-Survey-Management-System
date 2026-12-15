import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { clearDatabase, startTestServer } from "../helpers/testServer.js";

describe("charging", () => {
  let server;
  beforeAll(async () => {
    server = await startTestServer({ timings: { chargePercentMs: 10 } });
  });
  beforeEach(() => clearDatabase(server.prisma));
  afterAll(() => server.stop());

  it("fills the battery, tells the dashboards and makes the drone available", async () => {
    const dashboard = await server.connectDashboard();
    const drone = await server.createDrone({ status: "CHARGING", batteryPercent: 95 });
    const idle = await server.createDrone({ batteryPercent: 50 });

    await vi.waitFor(
      async () =>
        expect(await server.getDrone(drone.id)).toMatchObject({
          status: "AVAILABLE",
          batteryPercent: 100,
        }),
      { timeout: 5000 },
    );
    expect((await server.getDrone(idle.id)).batteryPercent).toBe(50);

    await vi.waitFor(() =>
      expect(dashboard.events.map(({ data }) => `${data.batteryPercent} ${data.status}`)).toEqual([
        "96 CHARGING",
        "97 CHARGING",
        "98 CHARGING",
        "99 CHARGING",
        "100 AVAILABLE",
      ]),
    );
    dashboard.close();
  });

  it("stops where it is when the drone is unplugged", async () => {
    const { id } = await server.createDrone({ status: "CHARGING", batteryPercent: 10 });
    await vi.waitFor(async () =>
      expect((await server.getDrone(id)).batteryPercent).toBeGreaterThan(11),
    );
    const res = await server.api.patch(`/api/drones/${id}/status`).send({ status: "AVAILABLE" });

    await new Promise((resolve) => setTimeout(resolve, 100));
    expect((await server.getDrone(id)).batteryPercent).toBe(res.body.batteryPercent);
  });
});
