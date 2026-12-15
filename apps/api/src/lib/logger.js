import pino from "pino";
import pretty from "pino-pretty";

// Readable, coloured lines in development; one JSON object per line otherwise,
// which is the format log collectors expect.
export function createLogger({ env, logLevel }) {
  const options = { level: logLevel };
  if (env !== "development") return pino(options);

  return pino(options, pretty({ sync: true, ignore: "pid,hostname", translateTime: "HH:MM:ss" }));
}
