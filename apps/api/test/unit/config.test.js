import { describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config.js";

const DATABASE_URL = "postgresql://user:pass@localhost:5432/db";

describe("loadConfig", () => {
  it("only needs DATABASE_URL", () => {
    expect(loadConfig({ DATABASE_URL })).toEqual({
      env: "development",
      port: 3000,
      databaseUrl: DATABASE_URL,
      corsOrigins: ["http://localhost:5173"],
      simSpeed: 5,
      logLevel: "info",
    });
  });

  it("reads a list of allowed origins", () => {
    const config = loadConfig({ DATABASE_URL, CORS_ORIGIN: "http://a.test, http://b.test" });
    expect(config.corsOrigins).toEqual(["http://a.test", "http://b.test"]);
  });

  it("treats a blank setting as missing", () => {
    expect(loadConfig({ DATABASE_URL, PORT: "" }).port).toBe(3000);
    expect(() => loadConfig({ DATABASE_URL: "" })).toThrow(/DATABASE_URL is required/);
  });

  it("lists every problem in one message", () => {
    const load = () => loadConfig({ DATABASE_URL: "mysql://localhost/db", PORT: "abc" });
    expect(load).toThrow(/PORT/);
    expect(load).toThrow(/DATABASE_URL must be a postgresql:\/\//);
  });
});
