import http from "node:http";
import { createApp } from "./app.js";
import { createPrismaClient } from "./lib/prisma.js";
import { createAnalyticsService } from "./modules/analytics/analytics.service.js";
import { createDronesService } from "./modules/drones/drones.service.js";
import { createMissionLifecycle } from "./modules/missions/missions.lifecycle.js";
import { createMissionsService } from "./modules/missions/missions.service.js";
import { createRealtime } from "./realtime.js";
import { createChargingStation } from "./simulation/chargingStation.js";
import { MissionRunner } from "./simulation/missionRunner.js";

// Wires the parts together. Each part receives what it needs as arguments
// instead of importing it, which keeps dependencies visible and replaceable.
export function createServer({ config, logger, timings }) {
  const { simSpeed } = config;
  const prisma = createPrismaClient(config);
  const realtime = createRealtime({ config, logger });

  const lifecycle = createMissionLifecycle({ prisma, realtime });
  const runner = new MissionRunner({ prisma, lifecycle, logger, simSpeed, timings });
  const chargingStation = createChargingStation({
    prisma,
    realtime,
    logger,
    simSpeed,
    percentMs: timings?.chargePercentMs,
  });
  const missionsService = createMissionsService({ prisma, realtime, lifecycle, runner });
  const dronesService = createDronesService({ prisma, realtime, missionsService });
  const analyticsService = createAnalyticsService({ prisma });

  const app = createApp({
    config,
    logger,
    prisma,
    dronesService,
    missionsService,
    analyticsService,
  });
  const httpServer = http.createServer(app);
  // After the app: Socket.IO handles its own path and passes the rest to Express.
  realtime.attach(httpServer);

  return {
    prisma,

    async start() {
      await prisma.$connect();
      await new Promise((resolve, reject) => {
        httpServer.once("error", reject);
        httpServer.listen(config.port, resolve);
      });
      // Last, so a server that cannot get its port never touches any data.
      await runner.resumeInterrupted();
      chargingStation.start();
      return httpServer.address().port;
    },

    // Stop taking requests, let running work finish, then let go of the database.
    async stop() {
      await realtime.close();
      await Promise.all([runner.shutdown(), chargingStation.shutdown()]);
      await prisma.$disconnect();
    },
  };
}
