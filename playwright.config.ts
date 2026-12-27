import { defineConfig, devices } from "@playwright/test";

import {
  E2E_GOOGLE_CLIENT_ID,
  e2eOrigin,
  e2eDatabaseEnv,
  unreachableDatabaseEnv,
  unreachableDatabaseOrigin,
} from "./e2e/database";

const PORT = new URL(e2eOrigin).port;
const CI = !!process.env.CI;
const phone = devices["Pixel 7"];

export default defineConfig({
  testDir: "e2e",
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: e2eOrigin,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: {
      args: ["--host-resolver-rules=MAP accounts.google.com ~NOTFOUND"],
    },
  },
  projects: [
    { name: "db-setup", testMatch: "db.setup.ts" },
    {
      name: "auth-setup",
      testMatch: "auth.setup.ts",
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
  webServer: [
    {
      command: `rm -rf .next/cache/fetch-cache && next start --port ${PORT}`,
      url: `${e2eOrigin}/robots.txt`,
      env: { ...e2eDatabaseEnv, AUTH_GOOGLE_ID: E2E_GOOGLE_CLIENT_ID },
    },
    {
      command: `next start --port ${new URL(unreachableDatabaseOrigin).port}`,
      url: `${unreachableDatabaseOrigin}/robots.txt`,
      env: {
        ...unreachableDatabaseEnv,
        AUTH_GOOGLE_ID: E2E_GOOGLE_CLIENT_ID,
      },
    },
  ],
});
