import cors from "cors";
import express from "express";
import { pinoHttp } from "pino-http";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { analyticsRoutes } from "./modules/analytics/analytics.routes.js";
import { dronesRoutes } from "./modules/drones/drones.routes.js";
import { healthRoutes } from "./modules/health/health.routes.js";
import { missionsRoutes } from "./modules/missions/missions.routes.js";

// Successful requests are logged at debug, to keep the default output readable.
function requestLogLevel(req, res, err) {
  if (err || res.statusCode >= 500) return "error";
  return res.statusCode >= 400 ? "warn" : "debug";
}

// Builds the Express app from services that already exist, so a test can pass in
// its own.
export function createApp({
  config,
  logger,
  prisma,
  dronesService,
  missionsService,
  analyticsService,
}) {
  const app = express();

  app.disable("x-powered-by");
  app.use(
    pinoHttp({
      logger,
      customLogLevel: requestLogLevel,
      serializers: {
        req: ({ method, url }) => ({ method, url }),
        res: ({ statusCode }) => ({ statusCode }),
      },
    }),
  );
  app.use(cors({ origin: config.corsOrigins }));
  app.use(express.json());

  app.use("/api/health", healthRoutes({ prisma }));
  app.use("/api/drones", dronesRoutes({ dronesService }));
  app.use("/api/missions", missionsRoutes({ missionsService }));
  app.use("/api/analytics", analyticsRoutes({ analyticsService }));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
