import { test as base, expect } from "@playwright/test";

// Automatic: every test fails on an uncaught page error, so each one also
// checks the page is healthy. Console errors don't count.
export const test = base.extend<{ failOnPageError: void }>({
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
