import { test as base, expect, type Page } from "@playwright/test";

import { type Role, roles, storageStatePath } from "./roles";

type AppTheme = "light" | "dark" | "system";

export const test = base.extend<{
  appTheme: AppTheme | undefined;
  failOnPageError: void;
  hasScreenLock: boolean;
  role: Role | undefined;
}>({
  appTheme: [undefined, { option: true }],
  hasScreenLock: [false, { option: true }],
  context: async ({ appTheme, context, hasScreenLock }, use) => {
    if (!hasScreenLock) {
      await context.addInitScript(() => {
        if (typeof PublicKeyCredential === "undefined") return;
        PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable =
          async () => false;
      });
    }
    if (appTheme) {
      await context.addInitScript((value) => {
        localStorage.setItem("theme", value);
      }, appTheme);
    }
    await use(context);
  },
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
  await page.keyboard.press("Escape");
  await expect(sidebar).toBeHidden();
}

export { expect };
