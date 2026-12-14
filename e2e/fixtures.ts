import { test as base, expect, type Page } from "@playwright/test";

import { type Role, roles, storageStatePath } from "./roles";

export const test = base.extend<{
  failOnPageError: void;
  role: Role | undefined;
}>({
  role: [undefined, { option: true }],
  storageState: async ({ role, storageState }, use) => {
    await use(role ? storageStatePath(role) : storageState);
  },
  failOnPageError: [
    async ({ page }, use) => {
      const errors: Error[] = [];
      page.on("pageerror", (error) => errors.push(error));
      await use();
      expect(errors, "uncaught page errors").toEqual([]);
    },
    { auto: true },
  ],
});

export async function expectHydrated(page: Page) {
  await expect(page.locator("body[data-hydrated]")).toBeAttached();
}

export async function expectSignedInAs(page: Page, role: Role) {
  await page.getByRole("button", { name: "Toggle Sidebar" }).click();
  const sidebar = page.getByRole("dialog", { name: "Sidebar" });
  await expect(sidebar.getByText(roles[role].name)).toBeVisible();
  await expect(sidebar.getByText(roles[role].email)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sidebar).toBeHidden();
}

export { expect };
