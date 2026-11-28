import { execFileSync } from "node:child_process";

import { test as setup } from "@playwright/test";

import { e2eDatabaseEnv } from "./database";

// Shells out to the repo's script because e2e code never imports from src.
setup("reset and seed the e2e database", () => {
  execFileSync("pnpm", ["db:reset"], {
    env: { ...process.env, ...e2eDatabaseEnv },
    // Piped so its route list stays out of the report; on failure, stderr is in
    // the thrown error.
    stdio: "pipe",
  });
});
