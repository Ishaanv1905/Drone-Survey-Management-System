import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { emitFromServer, MISSION, mockApi, page, renderApp } from "./helpers";

describe("missions page", () => {
  it("invites the user to plan a mission when there are none", async () => {
    mockApi({ "GET /missions": page({ missions: [] }) });
    renderApp("/missions");
    expect(await screen.findByText("No missions yet")).toBeVisible();
  });

  it("shows an error, and loads again on request", async () => {
    let isBroken = true;
    mockApi({
      "GET /missions": () =>
        isBroken
          ? { status: 500, body: { error: "Internal server error" } }
          : page({ missions: [MISSION] }),
    });
    renderApp("/missions");
    expect(await screen.findByRole("alert")).toHaveTextContent("Internal server error");

    isBroken = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Quarry survey")).toBeVisible();
  });

  it("updates progress when the server sends an event", async () => {
    mockApi({ "GET /missions": page({ missions: [{ ...MISSION, status: "IN_PROGRESS" }] }) });
    renderApp("/missions");
    const row = (await screen.findByText("Quarry survey")).closest("tr");

    emitFromServer("mission_update", { missionId: 1, status: "IN_PROGRESS", progress: 42 });
    const meter = within(row).getByRole("meter", { name: "Progress" });
    await waitFor(() => expect(meter).toHaveAttribute("aria-valuenow", "42"));
  });

  it("asks before cancelling a mission", async () => {
    const fetch = mockApi({
      "GET /missions": page({ missions: [MISSION] }),
      "POST /missions/1/abort": { ...MISSION, status: "ABORTED" },
    });
    const wasSent = () => fetch.mock.calls.some(([url]) => url.endsWith("/missions/1/abort"));
    renderApp("/missions");

    await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    const dialog = screen.getByRole("dialog", { name: "Cancel this mission?" });
    expect(wasSent()).toBe(false);

    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel mission" }));
    await waitFor(() => expect(wasSent()).toBe(true));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows the reason when the server refuses to start a mission", async () => {
    mockApi({
      "GET /missions": page({ missions: [MISSION] }),
      "POST /missions/1/start": { status: 409, body: { error: "Mission is ABORTED" } },
    });
    renderApp("/missions");
    await userEvent.click(await screen.findByRole("button", { name: "Start" }));
    expect(await screen.findByText("Mission is ABORTED")).toBeVisible();
  });
});
