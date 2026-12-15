import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { startTestServer } from "../helpers/testServer.js";

describe("HTTP basics", () => {
  let server;
  beforeAll(async () => {
    server = await startTestServer();
  });
  afterAll(() => server.stop());

  it("reports healthy when the database responds", async () => {
    const res = await server.api.get("/api/health").expect(200);
    expect(res.body).toMatchObject({ status: "ok", database: "up" });
  });

  it("reports 503 when it does not", async () => {
    const query = vi.spyOn(server.prisma, "$queryRaw").mockRejectedValueOnce(new Error("down"));
    const res = await server.api.get("/api/health").expect(503);
    expect(res.body).toEqual({ status: "error", database: "down" });
    query.mockRestore();
  });

  it("only lets the dashboard's origin read responses", async () => {
    const allowed = await server.api.get("/api/health").set("Origin", "http://localhost:5173");
    expect(allowed.headers["access-control-allow-origin"]).toBe("http://localhost:5173");

    const other = await server.api.get("/api/health").set("Origin", "http://evil.test");
    expect(other.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("answers unknown routes with JSON", async () => {
    const res = await server.api.get("/api/nope").expect(404);
    expect(res.body.error).toBe("Route not found: GET /api/nope");
  });

  it("rejects a body that is not JSON", async () => {
    const res = await server.api
      .post("/api/drones")
      .set("Content-Type", "application/json")
      .send("{oops")
      .expect(400);
    expect(res.body.error).toBe("Request body is not valid JSON");
  });

  it("does not reveal details of unexpected errors", async () => {
    const query = vi
      .spyOn(server.prisma.drone, "findMany")
      .mockRejectedValueOnce(new Error("password=hunter2"));
    const res = await server.api.get("/api/drones").expect(500);
    expect(res.body).toEqual({ error: "Internal server error" });
    query.mockRestore();
  });
});
