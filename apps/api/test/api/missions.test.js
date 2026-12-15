import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { planSurvey } from "@drone-survey/shared";
import { clearDatabase, FIELD, HOME, startTestServer } from "../helpers/testServer.js";

const countByStatus = (responses, status) => responses.filter((r) => r.status === status).length;

describe("/api/missions", () => {
  let server;
  let drone;
  beforeAll(async () => {
    server = await startTestServer();
  });
  beforeEach(async () => {
    await clearDatabase(server.prisma);
    drone = await server.createDrone();
  });
  afterAll(() => server.stop());

  describe("planning", () => {
    it("saves the mission, the planned route and a log entry, and reserves the drone", async () => {
      const { id } = await server.planMission(drone.id);

      const mission = await server.getMission(id);
      expect(mission).toMatchObject({ status: "PLANNED", progressPercent: 0, report: null });
      expect(mission.drone.status).toBe("IN_MISSION");
      expect(mission.boundary).toEqual(FIELD);
      // Exactly what the dashboard showed in its preview.
      expect(mission.waypoints).toMatchObject(planSurvey(server.missionBody(drone.id)).waypoints);

      const logs = await server.api.get(`/api/missions/${id}/logs`).expect(200);
      expect(logs.body).toMatchObject([{ fromStatus: null, toStatus: "PLANNED" }]);
    });

    it("rejects invalid input without reserving the drone", async () => {
      const body = server.missionBody(drone.id, { altitude: 0, overlapPercent: 200 });
      const res = await server.api.post("/api/missions").send(body).expect(400);

      expect(res.body.details.map(({ field }) => field)).toEqual(["altitude", "overlapPercent"]);
      expect((await server.getDrone(drone.id)).status).toBe("AVAILABLE");
    });

    it("explains why an area cannot be surveyed", async () => {
      const boundary = [FIELD[0], FIELD[2], FIELD[1], FIELD[3]];
      const body = server.missionBody(drone.id, { boundary });
      const res = await server.api.post("/api/missions").send(body).expect(400);

      expect(res.body.error).toBe("The outline of the area crosses itself");
      expect(res.body.details[0].field).toBe("boundary");
      expect((await server.getDrone(drone.id)).status).toBe("AVAILABLE");
    });

    it("works out the flight from where the drone is parked", async () => {
      const { id } = await server.planMission(drone.id);
      expect(await server.getMission(id)).toMatchObject({
        homeLatitude: HOME.latitude,
        homeLongitude: HOME.longitude,
        startBattery: 90,
        flightSeconds: 0,
        plannedSeconds: expect.any(Number),
      });
    });

    it.each([
      ["has too little battery", { batteryPercent: 21 }, /needs \d+% battery.*has 21%/],
      ["is out of range", { latitude: 13.2 }, /beyond its radio range/],
    ])("refuses a flight when the drone %s, and leaves it free", async (_case, data, message) => {
      const { id } = await server.createDrone(data);
      const res = await server.api.post("/api/missions").send(server.missionBody(id)).expect(409);

      expect(res.body.error).toMatch(message);
      expect((await server.getDrone(id)).status).toBe("AVAILABLE");
      expect(await server.prisma.mission.count()).toBe(0);
    });

    it("returns 404 for an unknown drone and 409 for a busy one", async () => {
      await server.api.post("/api/missions").send(server.missionBody(999)).expect(404);

      const charging = await server.createDrone({ status: "CHARGING" });
      await server.api.post("/api/missions").send(server.missionBody(charging.id)).expect(409);
      expect(await server.prisma.mission.count()).toBe(0);
    });

    it("gives the drone to only one of many simultaneous requests", async () => {
      const responses = await Promise.all(
        Array.from({ length: 20 }, () =>
          server.api.post("/api/missions").send(server.missionBody(drone.id)),
        ),
      );

      expect(countByStatus(responses, 201)).toBe(1);
      expect(countByStatus(responses, 409)).toBe(19);
      expect(await server.prisma.mission.count()).toBe(1);
    });
  });

  describe("reading", () => {
    it("filters the list by status", async () => {
      const { id } = await server.planMission(drone.id);

      const planned = await server.api.get("/api/missions?status=PLANNED").expect(200);
      expect(planned.body.missions.map((mission) => mission.id)).toEqual([id]);
      const completed = await server.api.get("/api/missions?status=COMPLETED").expect(200);
      expect(completed.body.missions).toEqual([]);
      await server.api.get("/api/missions?status=NOPE").expect(400);
    });

    it.each(["/api/missions/999", "/api/missions/999/logs"])("GET %s returns 404", (url) =>
      server.api.get(url).expect(404),
    );

    it("returns 400 for an id that is not a number", () =>
      server.api.get("/api/missions/abc").expect(400));
  });

  describe("starting and aborting", () => {
    it("starts a mission only once, even when asked many times at once", async () => {
      const { id } = await server.planMission(drone.id);
      const responses = await Promise.all(
        Array.from({ length: 10 }, () => server.api.post(`/api/missions/${id}/start`)),
      );

      expect(countByStatus(responses, 200)).toBe(1);
      expect(countByStatus(responses, 409)).toBe(9);
      await server.api.post(`/api/missions/${id}/abort`).expect(200);
    });

    it("cancels a planned mission and frees its drone", async () => {
      const { id } = await server.planMission(drone.id);
      const res = await server.api.post(`/api/missions/${id}/abort`).expect(200);

      expect(res.body.status).toBe("ABORTED");
      expect((await server.getDrone(drone.id)).status).toBe("AVAILABLE");
      const logs = await server.api.get(`/api/missions/${id}/logs`);
      expect(logs.body.at(-1).message).toBe("Mission cancelled before launch");
    });

    it("cannot start or abort a mission that has ended", async () => {
      const { id } = await server.planMission(drone.id);
      await server.api.post(`/api/missions/${id}/abort`).expect(200);

      const abort = await server.api.post(`/api/missions/${id}/abort`).expect(409);
      expect(abort.body.error).toBe("Mission is ABORTED and cannot change to ABORTED");
      await server.api.post(`/api/missions/${id}/start`).expect(409);
    });

    it("returns 404 for a mission that does not exist", async () => {
      await server.api.post("/api/missions/999/start").expect(404);
      await server.api.post("/api/missions/999/abort").expect(404);
    });
  });
});
