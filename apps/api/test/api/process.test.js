import { spawn } from "node:child_process";
import { once } from "node:events";
import net from "node:net";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { TEST_DATABASE_URL } from "../helpers/testDatabase.js";

const API_DIR = fileURLToPath(new URL("../..", import.meta.url));

// Runs the API as its own process, the way `npm start` does.
function startProcess(env) {
  const child = spawn(process.execPath, ["src/index.js"], {
    cwd: API_DIR,
    env: {
      ...process.env,
      NODE_ENV: "production",
      DATABASE_URL: TEST_DATABASE_URL,
      PORT: "0",
      ...env,
    },
  });
  let output = "";
  const listeners = new Set();
  for (const stream of [child.stdout, child.stderr]) {
    stream.on("data", (chunk) => {
      output += chunk;
      for (const listener of listeners) listener();
    });
  }
  return {
    child,
    exited: once(child, "close").then(([code]) => ({ code, output })),
    outputMatching: (pattern) =>
      new Promise((resolve) => {
        const check = () => pattern.test(output) && resolve();
        listeners.add(check);
        check();
      }),
  };
}

describe("the API process", () => {
  it.each([
    ["DATABASE_URL is missing", { DATABASE_URL: "" }, /DATABASE_URL is required/],
    [
      "the database is down",
      { DATABASE_URL: "postgresql://a:b@localhost:1/x_test" },
      /npm run db:up/,
    ],
  ])("exits with advice when %s", async (_case, env, advice) => {
    const { code, output } = await startProcess(env).exited;
    expect(code).toBe(1);
    expect(output).toMatch(advice);
  });

  it("exits with advice when the port is taken", async () => {
    const other = net.createServer().listen(0);
    await once(other, "listening");
    const { code, output } = await startProcess({ PORT: String(other.address().port) }).exited;
    other.close();

    expect(code).toBe(1);
    expect(output).toMatch(/port is already in use/);
  });

  // Windows ends a process immediately instead of delivering the signal.
  it.skipIf(process.platform === "win32").each(["SIGTERM", "SIGINT"])(
    "shuts down cleanly on %s",
    async (signal) => {
      const { child, exited, outputMatching } = startProcess();
      await outputMatching(/API listening/);
      child.kill(signal);

      const { code, output } = await exited;
      expect(code).toBe(0);
      expect(output).toMatch(/Shutdown complete/);
    },
  );
});
