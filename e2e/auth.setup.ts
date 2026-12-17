import { mintSignInLink } from "./database";
import {
  expect,
  expectHydrated,
  expectSignedInAs,
  test as setup,
} from "./fixtures";
import { type Role, roles, storageStatePath } from "./roles";

for (const role of Object.keys(roles) as Role[]) {
  setup(`sign in as ${role}`, async ({ page, baseURL }) => {
    await page.goto(mintSignInLink(roles[role].email, baseURL).href);
    await expect(page).toHaveURL("/");
    await expectHydrated(page);
    await expectSignedInAs(page, role);
    await page.context().storageState({ path: storageStatePath(role) });
  });
}
