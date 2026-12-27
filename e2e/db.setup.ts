import { test as setup } from "@playwright/test";

import { pnpmOnE2eDatabase } from "./database";
import { seedRoutesFile } from "./seed-routes";

setup("reset and seed the e2e database", async () => {
  pnpmOnE2eDatabase(["db:create-e2e"]);
  pnpmOnE2eDatabase(["db:reset"], { SEED_ROUTES_FILE: seedRoutesFile });
});
