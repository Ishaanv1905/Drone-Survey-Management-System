import { loadConfig } from "./config.js";
import { createLogger } from "./lib/logger.js";
import { createServer } from "./server.js";

const SHUTDOWN_TIMEOUT_MS = 10_000;

// What to do about the most likely startup failures, by error code.
const STARTUP_HINTS = {
  P1000: "The database rejected the login. Check DATABASE_URL in apps/api/.env",
  P1001: "The database is not reachable. If you use the Docker one, run: npm run db:up",
  P2021: "The database is missing a table. Apply the migrations with: npm run db:deploy",
  P2022: "The database is missing a column. Apply the migrations with: npm run db:deploy",
  EADDRINUSE: "The port is already in use. Stop the other process or set PORT in apps/api/.env",
};

let config;
try {
  config = loadConfig();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

const logger = createLogger(config);
const server = createServer({ config, logger });

let stopping = false;
async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  logger.info(`${signal} received, shutting down`);

  setTimeout(() => {
    logger.error("Shutdown took too long, exiting");
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS).unref();

  await server.stop();
  logger.info("Shutdown complete");
  process.exit(0);
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

try {
  const port = await server.start();
  logger.info(`API listening on http://localhost:${port}`);
} catch (err) {
  logger.fatal({ err }, STARTUP_HINTS[err.code ?? err.errorCode] ?? "The API could not start");
  process.exit(1);
}
