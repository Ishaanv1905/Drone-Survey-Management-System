import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { DRONE, mockApi, page, renderApp } from "./helpers";

describe("fleet page", () => {
  it("checks the form before sending it", async () => {
    const fetch = mockApi({
      "GET /drones": page({ drones: [DRONE] }),
      "POST /drones": (body) => ({ ...DRONE, ...body }),
    });
    const sent = () => fetch.mock.calls.filter(([, options]) => options.method === "POST");
    renderApp("/fleet");

    await userEvent.click(await screen.findByRole("button", { name: "Add drone" }));
    const dialog = screen.getByRole("dialog", { name: "Add a drone" });
    const submit = within(dialog).getByRole("button", { name: "Add drone" });
    await userEvent.click(submit);

    const name = within(dialog).getByLabelText("Drone name");
    expect(name).toHaveAccessibleDescription("Drone name is required");
    expect(sent()).toHaveLength(0);

    await userEvent.type(name, "Echo");
    expect(name).not.toBeInvalid();
    await userEvent.click(submit);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(JSON.parse(sent()[0][1].body)).toMatchObject({ name: "Echo", batteryPercent: 100 });
  });

  it("warns before taking a drone off its mission", async () => {
    mockApi({ "GET /drones": page({ drones: [{ ...DRONE, status: "IN_MISSION" }] }) });
    renderApp("/fleet");
    await userEvent.click(await screen.findByRole("button", { name: "Send to charge" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("aborts that mission");
  });
});
