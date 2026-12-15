import { API_URL } from "./config";

// An error with a message that can be shown to the user as it is.
export class ApiError extends Error {
  constructor(message, { status, details } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

async function request(path, { method = "GET", body, signal } = {}) {
  let res;
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      method,
      signal,
      headers: body && { "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
    });
  } catch (err) {
    if (err.name === "AbortError") throw err;
    throw new ApiError("Cannot reach the server. Is the API running?");
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(data?.error ?? `The server answered with status ${res.status}`, {
      status: res.status,
      details: data?.details,
    });
  }
  return data;
}

// Leaves out filters that are not set.
function query(params) {
  const set = Object.entries(params).filter(([, value]) => value !== undefined && value !== "");
  return set.length ? `?${new URLSearchParams(set)}` : "";
}

export const api = {
  listMissions: (filters, signal) => request(`/missions${query(filters)}`, { signal }),
  getMission: (id, signal) => request(`/missions/${id}`, { signal }),
  getMissionLogs: (id, signal) => request(`/missions/${id}/logs`, { signal }),
  getTelemetry: (id, signal) => request(`/missions/${id}/telemetry`, { signal }),
  createMission: (body) => request("/missions", { method: "POST", body }),
  startMission: (id) => request(`/missions/${id}/start`, { method: "POST" }),
  abortMission: (id) => request(`/missions/${id}/abort`, { method: "POST" }),

  listDrones: (filters, signal) => request(`/drones${query(filters)}`, { signal }),
  createDrone: (body) => request("/drones", { method: "POST", body }),
  setDroneStatus: (id, status) =>
    request(`/drones/${id}/status`, { method: "PATCH", body: { status } }),

  getAnalytics: (signal) => request("/analytics", { signal }),
};
