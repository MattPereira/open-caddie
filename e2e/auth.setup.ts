import { pnpmOnE2eDatabase } from "./database";
import {
  expect,
  expectHydrated,
  expectSignedInAs,
  test as setup,
} from "./fixtures";
import { type Role, roles, storageStatePath } from "./roles";

for (const role of Object.keys(roles) as Role[]) {
  setup(`sign in as ${role}`, async ({ page, baseURL }) => {
    // The link is single-use, minted against the e2e database and pointing at
    // the e2e server.
    const link = pnpmOnE2eDatabase(["db:sign-in", roles[role].email], {
      AUTH_URL: baseURL,
    }).trim();

    await page.goto(link);
    await expect(page).toHaveURL("/");
    await expectHydrated(page);
    await expectSignedInAs(page, role);
    await page.context().storageState({ path: storageStatePath(role) });
  });
}
