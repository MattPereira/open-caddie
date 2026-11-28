import { test as base, expect } from "@playwright/test";

import { type Role, storageStatePath } from "./roles";

export const test = base.extend<{
  failOnPageError: void;
  // Sign a test in with `test.use({ role: "player" })`; unset means signed out.
  role: Role | undefined;
}>({
  role: [undefined, { option: true }],
  storageState: async ({ role, storageState }, use) => {
    await use(role ? storageStatePath(role) : storageState);
  },
  // Automatic: every test fails on an uncaught page error, so each one also
  // checks the page is healthy. Console errors don't count.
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

export { expect };
