import { describe, expect, it, vi } from "vitest";
import { api } from "../src/lib/api";
import { mockApi } from "./helpers";

describe("api client", () => {
  it("leaves filters that are not set out of the URL", async () => {
    const fetch = mockApi({ "GET /missions": {} });
    await api.listMissions({ page: 2, status: "", limit: undefined });
    expect(fetch.mock.calls[0][0]).toBe("http://localhost:3000/api/missions?page=2");
  });

  it("passes on the server's error message and details", async () => {
    const details = [{ field: "name", message: "Mission name is required" }];
    mockApi({
      "POST /missions": { status: 400, body: { error: "Mission name is required", details } },
    });
    await expect(api.createMission({})).rejects.toMatchObject({
      message: "Mission name is required",
      status: 400,
      details,
    });
  });

  it("explains when the server cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(api.getAnalytics()).rejects.toThrow("Cannot reach the server");
  });
});
