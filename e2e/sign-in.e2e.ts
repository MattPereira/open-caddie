import type { Page } from "@playwright/test";

import { expect, expectHydrated, expectSignedInAs, test } from "./fixtures";
import type { Role } from "./roles";

test("a signed-out visitor to a protected page is sent to sign in", async ({
  page,
}) => {
  await page.goto("/rounds/new");

  await expect(page).toHaveURL("/login");
  await expectHydrated(page);
});

// Signed in, /login sends a visitor home, so landing there proves the session.
async function expectSignedInAtHome(page: Page, role: Role | undefined) {
  if (!role) throw new Error("Set a role with test.use({ role })");
  await page.goto("/login");

  await expect(page).toHaveURL("/");
  await expectHydrated(page);
  await expect(page.getByRole("button", { name: "Add match" })).toBeVisible();
  await expectSignedInAs(page, role);
}

test.describe("as a Player", () => {
  test.use({ role: "player" });

  test("lands on home signed in", async ({ page, role }) => {
    await expectSignedInAtHome(page, role);
  });
});

test.describe("as a Player in a live Match", () => {
  test.use({ role: "liveMatchPlayer" });

  test("lands on home signed in, with their Round to score", async ({
    page,
    role,
  }) => {
    await expectSignedInAtHome(page, role);
    await expect(page.getByRole("link", { name: "Play round" })).toBeVisible();
  });
});

test.describe("as a Platform Admin", () => {
  test.use({ role: "platformAdmin" });

  test("lands on home signed in, able to add a Tournament", async ({
    page,
    role,
  }) => {
    await expectSignedInAtHome(page, role);
    await expect(
      page.getByRole("button", { name: "Add tournament" }),
    ).toBeVisible();
  });
});
