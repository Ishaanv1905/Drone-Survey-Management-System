import { z } from "zod";

// All environment access happens here, so a missing or malformed setting stops
// the server at startup with a clear message instead of failing later.
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(0).max(65535).default(3000),
  DATABASE_URL: z
    .string({ error: "is required (copy apps/api/.env.example to apps/api/.env)" })
    .regex(/^postgres(ql)?:\/\//, { error: "must be a postgresql:// connection string" }),
  // Comma-separated list of origins allowed to call the API from a browser.
  CORS_ORIGIN: z
    .string()
    .default("http://localhost:5173")
    .transform((value) =>
      value
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),
  // How many times faster than real time drones fly and charge.
  SIM_SPEED: z.coerce.number().min(1).max(100).default(5),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
});

export function loadConfig(env = process.env) {
  // A setting left blank in .env counts as not set.
  const settings = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ""));
  const result = envSchema.safeParse(settings);
  if (!result.success) {
    const problems = result.error.issues.map(
      (issue) => `  ${issue.path.join(".")} ${issue.message}`,
    );
    throw new Error(`Invalid environment configuration:\n${problems.join("\n")}`);
  }

  const { NODE_ENV, PORT, DATABASE_URL, CORS_ORIGIN, SIM_SPEED, LOG_LEVEL } = result.data;
  return {
    env: NODE_ENV,
    port: PORT,
    databaseUrl: DATABASE_URL,
    corsOrigins: CORS_ORIGIN,
    simSpeed: SIM_SPEED,
    logLevel: LOG_LEVEL,
  };
}
