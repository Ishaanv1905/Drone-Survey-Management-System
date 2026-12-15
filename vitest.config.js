import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { TEST_DATABASE_URL } from "./apps/api/test/helpers/testDatabase.js";

export default defineConfig({
  test: {
    projects: [
      {
        // Fast tests of plain logic. No database needed.
        test: {
          name: "unit",
          include: ["packages/*/test/**/*.test.js", "apps/api/test/unit/**/*.test.js"],
        },
      },
      {
        // Tests of the dashboard in a simulated browser.
        plugins: [react()],
        test: {
          name: "web",
          include: ["apps/web/test/**/*.test.{js,jsx}"],
          environment: "jsdom",
          testTimeout: 15_000,
          setupFiles: "./apps/web/test/setup.js",
        },
      },
      {
        // Tests against a running API and a real PostgreSQL database.
        test: {
          name: "api",
          include: ["apps/api/test/api/**/*.test.js"],
          globalSetup: "./apps/api/test/helpers/globalSetup.js",
          // Set explicitly, because Prisma would otherwise load apps/api/.env.
          env: { DATABASE_URL: TEST_DATABASE_URL },
          // The files share one database, so they run one at a time.
          fileParallelism: false,
          testTimeout: 15_000,
          hookTimeout: 15_000,
        },
      },
    ],
  },
});
