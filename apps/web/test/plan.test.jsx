import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { DRONE, MISSION, mockApi, page, renderApp } from "./helpers";

// Positions on the map in pixels. One pixel is about 4.7 metres.
const SQUARE = [
  [0, 0],
  [60, 0],
  [60, 60],
  [0, 60],
];

function drawOnMap(corners) {
  const map = document.querySelector(".leaflet-container");
  for (const [clientX, clientY] of corners) fireEvent.click(map, { clientX, clientY });
}

async function openPlanner(drone) {
  const fetch = mockApi({
    "GET /drones": page({ drones: [{ ...DRONE, ...drone }] }),
    "POST /missions": () => ({ ...MISSION, waypoints: [] }),
  });
  renderApp("/missions/new");
  await screen.findByRole("option", { name: /Drone-Alpha/ });
  return () => fetch.mock.calls.filter(([, options]) => options.method === "POST");
}

describe("mission planner", () => {
  it("says what is missing instead of sending an incomplete mission", async () => {
    const sent = await openPlanner();
    await userEvent.click(screen.getByRole("button", { name: "Save mission" }));

    expect(screen.getByText("Mission name is required")).toBeVisible();
    expect(screen.getByRole("alert")).toHaveTextContent("Mark at least 3 corners");
    expect(sent()).toHaveLength(0);
  });

  it("previews the route as soon as there is an area, and follows changes", async () => {
    await openPlanner();
    drawOnMap(SQUARE.slice(0, 2));
    expect(screen.queryByRole("region", { name: "Planned survey" })).not.toBeInTheDocument();

    drawOnMap(SQUARE.slice(2));
    const stats = await screen.findByRole("region", { name: "Planned survey" });
    expect(stats).toHaveTextContent("Photographed100%");
    const before = stats.textContent;

    await userEvent.click(screen.getByRole("radio", { name: "Crosshatch" }));
    await waitFor(() => expect(stats.textContent).not.toBe(before));
  });

  it("refuses an outline that crosses itself until it is corrected", async () => {
    const sent = await openPlanner();
    const [a, b, c, d] = SQUARE;
    drawOnMap([a, c, b, d]);
    expect(await screen.findByRole("alert")).toHaveTextContent("crosses itself");

    await userEvent.click(screen.getByRole("button", { name: "Save mission" }));
    expect(sent()).toHaveLength(0);

    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(screen.queryByText(/crosses itself/)).not.toBeInTheDocument());
  });

  it.each([
    ["its battery is low", { batteryPercent: 22 }, /including a reserve of 20%/],
    ["it is far away", { latitude: 20 }, /beyond its radio range/],
  ])("does not send a mission the drone cannot fly because %s", async (_case, drone, reason) => {
    const sent = await openPlanner({ latitude: null, ...drone });
    await userEvent.type(screen.getByLabelText("Mission name"), "Quarry");
    // In this order, because choosing a drone first moves the map to it.
    drawOnMap(SQUARE);
    await userEvent.selectOptions(screen.getByLabelText("Drone"), String(DRONE.id));
    expect(await screen.findByText(reason)).toBeVisible();

    await userEvent.click(screen.getByRole("button", { name: "Save mission" }));
    expect(screen.getByRole("alert")).toHaveTextContent("cannot fly the mission");
    expect(sent()).toHaveLength(0);
  });

  it("sends the area, not the route, because the server plans it", async () => {
    const sent = await openPlanner({ latitude: null, longitude: null });
    await userEvent.type(screen.getByLabelText("Mission name"), "Quarry");
    await userEvent.selectOptions(screen.getByLabelText("Drone"), String(DRONE.id));
    drawOnMap(SQUARE);
    await userEvent.click(screen.getByRole("button", { name: "Save mission" }));

    await waitFor(() => expect(sent()).toHaveLength(1));
    const body = JSON.parse(sent()[0][1].body);
    expect(body).toMatchObject({ name: "Quarry", droneId: DRONE.id, altitude: 60 });
    expect(body.boundary).toHaveLength(4);
    expect(body).not.toHaveProperty("waypoints");
  });
});
