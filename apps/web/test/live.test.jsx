import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { socket } from "../src/lib/socket";
import { DRONE, emitFromServer, MISSION, mockApi, page, renderApp } from "./helpers";

const sample = (second, data) => ({
  second,
  latitude: 12.97,
  longitude: 77.59,
  altitude: 60,
  speed: 8,
  batteryPercent: 80,
  signalStrength: 100,
  ...data,
});

const FLYING = {
  ...MISSION,
  status: "IN_PROGRESS",
  altitude: 60,
  overlapPercent: 70,
  plannedSeconds: 300,
  flightSeconds: 100,
  waypoints: [],
  drone: { ...DRONE, status: "IN_MISSION", altitude: 60, speed: 8 },
};

describe("live map", () => {
  it("separates flights, planned missions and parked drones", async () => {
    const parked = { ...DRONE, id: 8, name: "Drone-Beta" };
    mockApi({
      "GET /missions": page({ missions: [FLYING, { ...MISSION, id: 2, name: "Roof survey" }] }),
      "GET /missions/1/telemetry": [sample(0)],
      "GET /missions/2/telemetry": [],
      "GET /drones": page({ drones: [FLYING.drone, parked] }),
    });
    renderApp("/live");

    expect(await screen.findByText("1 drone is in the air.")).toBeVisible();
    const section = (name) => screen.getByRole("heading", { name }).closest("section");
    expect(within(section("In flight")).getByText("Quarry survey")).toBeVisible();
    expect(within(section("In flight")).getByText("3 min 20 s")).toBeVisible();
    expect(within(section("Ready to launch")).getByText("Roof survey")).toBeVisible();
    expect(within(section("On the ground")).getByText("Drone-Beta")).toBeVisible();
    expect(within(section("On the ground")).queryByText("Drone-Alpha")).not.toBeInTheDocument();
  });

  it("offers to plan a mission when there are none", async () => {
    mockApi({ "GET /missions": page({ missions: [] }), "GET /drones": page({ drones: [DRONE] }) });
    renderApp("/live");
    expect(await screen.findByText("Nothing is flying right now.")).toBeVisible();
    expect(screen.getByRole("link", { name: "Plan a mission" })).toBeVisible();
  });
});

describe("flight recorder", () => {
  const readTime = () => screen.getByRole("slider").getAttribute("aria-valuetext");

  async function openMission(telemetry) {
    const getTelemetry = vi.fn(telemetry);
    mockApi({
      "GET /missions/1": FLYING,
      "GET /missions/1/logs": [],
      "GET /missions/1/telemetry": getTelemetry,
    });
    renderApp("/missions/1");
    await screen.findByRole("slider");
    return getTelemetry;
  }

  it("watches the mission and adds the samples that arrive", async () => {
    const watched = vi.fn();
    socket.on("watch_mission", watched);
    await openMission(() => [sample(0), sample(2)]);
    expect(watched).toHaveBeenCalledWith(1);
    expect(readTime()).toMatch(/^2 s/);

    emitFromServer("mission_telemetry", { missionId: 1, samples: [sample(4), sample(6)] });
    await waitFor(() => expect(readTime()).toMatch(/^6 s/));
    // Those of other missions do not belong here.
    emitFromServer("mission_telemetry", { missionId: 2, samples: [sample(8)] });
    expect(readTime()).toMatch(/^6 s/);
  });

  it("fetches the recording again when samples went missing", async () => {
    let recording = [sample(0)];
    const getTelemetry = await openMission(() => recording);

    recording = [0, 2, 4, 6, 8].map((second) => sample(second));
    emitFromServer("mission_telemetry", { missionId: 1, samples: [sample(8)] });
    await waitFor(() => expect(readTime()).toMatch(/^8 s/));
    expect(getTelemetry).toHaveBeenCalledTimes(2);
  });

  it("stays at the moment the user picked until they go back to live", async () => {
    await openMission(() => [sample(0, { altitude: 0 }), sample(2)]);
    const slider = screen.getByRole("slider");
    fireEvent.change(slider, { target: { value: "0" } });
    expect(readTime()).toMatch(/^0 s: Altitude 0 m/);

    emitFromServer("mission_telemetry", { missionId: 1, samples: [sample(4)] });
    expect(readTime()).toMatch(/^0 s/);
    await userEvent.click(screen.getByRole("button", { name: "Live" }));
    expect(readTime()).toMatch(/^4 s/);
  });
});
