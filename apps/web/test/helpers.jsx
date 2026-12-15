import { QueryClientProvider } from "@tanstack/react-query";
import { act, render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Toaster } from "sonner";
import { vi } from "vitest";
import App from "../src/App";
import { createQueryClient } from "../src/lib/queries";
import { socket } from "../src/lib/socket";

export function renderApp(path) {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
      <Toaster />
    </QueryClientProvider>,
  );
}

// Answers requests from a table such as { "GET /missions": { missions: [] } }.
// A function receives the request body. To answer with an error, use
// { status: 409, body: { error: "..." } }.
export function mockApi(routes) {
  const fetchMock = vi.fn(async (url, { method = "GET", body } = {}) => {
    const { pathname } = new URL(url);
    const key = `${method} ${pathname.replace("/api", "")}`;
    const answer = routes[key];
    if (answer === undefined) return new Response("{}", { status: 404 });

    const data = typeof answer === "function" ? answer(body && JSON.parse(body)) : answer;
    // Missions and drones have a `status` too, so look for `body`.
    return data.body ? Response.json(data.body, { status: data.status }) : Response.json(data);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

export const emitFromServer = (event, data) => act(() => socket.emit(event, data));

export const DRONE = {
  id: 7,
  name: "Drone-Alpha",
  status: "AVAILABLE",
  batteryPercent: 85,
  latitude: 12.97,
  longitude: 77.59,
  altitude: 0,
  speed: 0,
  signalStrength: 100,
  lastHeartbeat: null,
};

export const MISSION = {
  id: 1,
  name: "Quarry survey",
  status: "PLANNED",
  areaType: "GRID",
  progressPercent: 0,
  createdAt: "2026-01-15T09:00:00.000Z",
  drone: { ...DRONE, status: "IN_MISSION" },
  report: null,
};

export const page = (items) => ({
  ...items,
  pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
});
