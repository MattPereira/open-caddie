import { defineConfig, devices } from "@playwright/test";

import { e2eDatabaseEnv } from "./e2e/database";

const PORT = 3100;
const CI = !!process.env.CI;
const phone = devices["Pixel 7"];

export default defineConfig({
  testDir: "e2e",
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  // Setup projects rather than globalSetup, so setup shows in traces and the
  // report.
  projects: [
    { name: "db-setup", testMatch: "db.setup.ts" },
    {
      name: "auth-setup",
      testMatch: "auth.setup.ts",
      // Its signed-in check opens the sidebar, a dialog only on a phone.
      use: { ...phone },
      dependencies: ["db-setup"],
    },
    {
      name: "pixel-7",
      testMatch: "**/*.e2e.ts",
      use: { ...phone },
      dependencies: ["auth-setup"],
    },
  ],
  webServer: {
    // No reuseExistingServer: a reused server keeps serving old code. The home
    // page's unstable_cache (revalidate: false) survives restarts in the fetch
    // cache, and the seed's dates follow today, so it's cleared on every start.
    command: `rm -rf .next/cache/fetch-cache && next start --port ${PORT}`,
    // The server starts before db-setup runs, so readiness is probed on a
    // route that doesn't read the database.
    url: `http://localhost:${PORT}/robots.txt`,
    // Auth.js only trusts the Host header on Vercel unless told to.
    env: { ...e2eDatabaseEnv, AUTH_TRUST_HOST: "true" },
  },
});
