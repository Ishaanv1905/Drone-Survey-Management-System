import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { TEST_DATABASE_URL } from "./testDatabase.js";

const API_DIR = fileURLToPath(new URL("../..", import.meta.url));
const PRISMA_CLI = createRequire(import.meta.url).resolve("prisma/build/index.js");

// Runs once before the API tests: creates the test database if it does not
// exist yet and applies every migration to it.
export default function setup() {
  // The tests delete all data, so never let them near a normal database.
  const { pathname } = new URL(TEST_DATABASE_URL);
  if (!pathname.endsWith("_test")) {
    throw new Error(`The test database name must end in "_test", but it is "${pathname.slice(1)}"`);
  }

  try {
    execFileSync(process.execPath, [PRISMA_CLI, "migrate", "deploy"], {
      cwd: API_DIR,
      env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
      encoding: "utf8",
    });
  } catch (err) {
    throw new Error(
      `Could not prepare the test database. Is it running? Start it with: npm run db:up\n${err.stderr}`,
      { cause: err },
    );
  }
}
