import { execFileSync } from "node:child_process";

import { expect, test as setup } from "@playwright/test";

import { e2eDatabaseEnv } from "./database";
import { type Role, roles, storageStatePath } from "./roles";

for (const role of Object.keys(roles) as Role[]) {
  setup(`sign in as ${role}`, async ({ page, baseURL }) => {
    // Shells out because e2e never imports src. The link is single-use, minted
    // against the e2e database and pointing at the e2e server.
    const link = execFileSync("pnpm", ["-s", "db:sign-in", roles[role].email], {
      env: { ...process.env, ...e2eDatabaseEnv, AUTH_URL: baseURL },
      encoding: "utf8",
    }).trim();

    await page.goto(link);
    await expect(page).toHaveURL("/");
    await page.context().storageState({ path: storageStatePath(role) });
  });
}
