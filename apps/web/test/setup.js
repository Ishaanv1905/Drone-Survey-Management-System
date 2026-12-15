import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// Pages load on demand, which can take a moment the first time.
configure({ asyncUtilTimeout: 5000 });

// Tests send socket events with `emitFromServer` instead of a real connection.
vi.mock("socket.io-client", async () => {
  const { default: EventEmitter } = await import("node:events");
  const socket = Object.assign(new EventEmitter(), { connected: true });
  return { io: () => socket };
});

// jsdom does not implement modal dialogs.
HTMLDialogElement.prototype.showModal ??= function () {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function () {
  this.open = false;
  this.dispatchEvent(new Event("close"));
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
