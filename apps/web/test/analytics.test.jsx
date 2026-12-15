import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { niceTicks } from "../src/components/charts/ticks";
import { mockApi, page, renderApp } from "./helpers";

describe("niceTicks", () => {
  it.each([
    [0, [0, 1]],
    [3, [0, 1, 2, 3]],
    [70, [0, 20, 40, 60, 80]],
    [123_456, [0, 50_000, 100_000, 150_000]],
  ])("covers 0 to %i with round numbers", (max, ticks) => {
    expect(niceTicks(max)).toEqual(ticks);
  });
});

describe("analytics page", () => {
  const summary = {
    completedMissions: 3,
    totalDistanceMeters: 9000,
    totalAreaCovered: 150_000,
    totalDurationSeconds: 1800,
    statusCounts: {},
    weekly: [
      { weekStart: "2026-01-05T00:00:00.000Z", missions: 1, areaCovered: 50_000 },
      { weekStart: "2026-01-12T00:00:00.000Z", missions: 2, areaCovered: 100_000 },
    ],
    byDrone: [{ id: 1, name: "Alpha", missions: 3, flightSeconds: 1800 }],
  };

  it("shows the value of a column on focus, hides it on Escape, and has a table", async () => {
    mockApi({ "GET /analytics": summary, "GET /missions": page({ missions: [] }) });
    renderApp("/analytics");

    const column = await screen.findByRole("listitem", { name: /10\.0 ha, 2 missions/ });
    column.focus();
    expect(await within(column).findByText("10.0 ha")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(within(column).queryByText("10.0 ha")).not.toBeInTheDocument();

    await userEvent.click(screen.getByText("Show as a table"));
    expect(screen.getByRole("columnheader", { name: "Week starting" })).toBeVisible();
  });
});
