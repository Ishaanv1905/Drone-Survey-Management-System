import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockApi, renderApp } from "./helpers";

// The fact under a step, e.g. "8.3 ha" for "Draw the area".
const factOf = (step) => screen.getByRole("heading", { name: step }).nextElementSibling.textContent;

describe("home page", () => {
  beforeEach(() => {
    // Keeps the demo still, so that the tests do not depend on timing.
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
  });

  it("explains the project without needing the API", async () => {
    const fetch = mockApi({});
    renderApp("/");
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("Outline a field");
    expect(screen.getByRole("link", { name: "Plan a mission" })).toHaveAttribute(
      "href",
      "/missions/new",
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it("plans the field again when the settings change", async () => {
    renderApp("/");
    await screen.findByRole("heading", { level: 1 });
    const photos = factOf("Read the report");
    const area = factOf("Draw the area");

    await userEvent.click(screen.getByRole("radio", { name: "Crosshatch" }));
    expect(parseInt(factOf("Read the report"))).toBeGreaterThan(parseInt(photos));
    expect(factOf("Draw the area")).toBe(area);
  });

  it("lets the keyboard move a corner, and explains an outline that cannot be flown", async () => {
    renderApp("/");
    const corner = await screen.findByRole("button", { name: /^Corner 1 / });
    const area = factOf("Draw the area");

    fireEvent.keyDown(corner, { key: "ArrowLeft" });
    expect(factOf("Draw the area")).not.toBe(area);
    expect(screen.queryByText("Drag a corner")).not.toBeInTheDocument();

    // Far to the right, so that two edges cross.
    for (let i = 0; i < 40; i++) fireEvent.keyDown(corner, { key: "ArrowRight" });
    expect(screen.getByRole("alert")).toHaveTextContent("The outline of the area crosses itself");
    expect(screen.getByRole("button", { name: "Play" })).toBeDisabled();
  });

  it("shows the drone at the chosen moment", async () => {
    renderApp("/");
    const slider = await screen.findByRole("slider", { name: "Moment in the flight" });
    fireEvent.change(slider, { target: { value: "1" } });
    expect(screen.getByRole("button", { name: "Fly again" })).toBeVisible();
    expect(screen.getByText("0 m/s")).toBeVisible();
  });
});
