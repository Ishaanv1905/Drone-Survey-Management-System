import { io } from "socket.io-client";
import request from "supertest";
import { vi } from "vitest";
import { loadConfig } from "../../src/config.js";
import { createLogger } from "../../src/lib/logger.js";
import { createServer } from "../../src/server.js";
import { TEST_DATABASE_URL } from "./testDatabase.js";

// Three seconds of flight per tick, and a tick every few milliseconds, so a
// whole flight takes about a second.
const FAST_TIMINGS = { tickMs: 2, chargePercentMs: 60_000 };
const FAST_SIMULATION = 1500;

// A field of about 215 by 110 metres.
export const FIELD = [
  { latitude: 12.97, longitude: 77.59 },
  { latitude: 12.97, longitude: 77.592 },
  { latitude: 12.971, longitude: 77.592 },
  { latitude: 12.971, longitude: 77.59 },
];

// About 110 metres south of the field.
export const HOME = { latitude: 12.969, longitude: 77.59 };

// Starts the real API on a free port, with helpers for talking to it.
export async function startTestServer({ timings, simSpeed = FAST_SIMULATION } = {}) {
  const config = loadConfig({
    NODE_ENV: "test",
    PORT: "0",
    DATABASE_URL: TEST_DATABASE_URL,
    LOG_LEVEL: "silent",
  });
  const server = createServer({
    config: { ...config, simSpeed },
    logger: createLogger(config),
    timings: { ...FAST_TIMINGS, ...timings },
  });
  const url = `http://localhost:${await server.start()}`;
  const api = request(url);

  const getMission = async (id) => (await api.get(`/api/missions/${id}`).expect(200)).body;

  return {
    api,
    prisma: server.prisma,
    stop: server.stop,
    getMission,
    getDrone: (id) => server.prisma.drone.findUnique({ where: { id } }),

    createDrone: (data) =>
      server.prisma.drone.create({
        data: {
          name: "Drone",
          status: "AVAILABLE",
          batteryPercent: 90,
          latitude: HOME.latitude,
          longitude: HOME.longitude,
          ...data,
        },
      }),

    missionBody: (droneId, data) => ({
      name: "Survey",
      droneId,
      areaType: "GRID",
      altitude: 60,
      overlapPercent: 70,
      boundary: FIELD,
      ...data,
    }),

    async planMission(droneId, data) {
      const res = await api.post("/api/missions").send(this.missionBody(droneId, data)).expect(201);
      return res.body;
    },

    startMission: (id) => api.post(`/api/missions/${id}/start`).expect(200),

    waitForStatus: (id, status) =>
      vi.waitFor(
        async () => {
          const mission = await getMission(id);
          if (mission.status !== status) throw new Error(`${mission.status}, expected ${status}`);
          return mission;
        },
        { timeout: 10_000, interval: 20 },
      ),

    // Connects a dashboard and records every event it receives, in order.
    async connectDashboard() {
      const socket = io(url, { transports: ["websocket"] });
      const events = [];
      socket.onAny((name, data) => events.push({ name, data }));
      await new Promise((resolve, reject) => {
        socket.once("connect", resolve);
        socket.once("connect_error", reject);
      });
      return {
        events,
        send: (name, data) => socket.emit(name, data),
        close: () => socket.close(),
      };
    },
  };
}

export async function clearDatabase(prisma) {
  await prisma.$executeRaw`
    TRUNCATE "MissionLog", "SurveyReport", "Waypoint", "Mission", "Drone" RESTART IDENTITY CASCADE
  `;
}
