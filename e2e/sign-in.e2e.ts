import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { type Role, roles } from "./roles";

test("a signed-out visitor to a protected page is sent to sign in", async ({
  page,
}) => {
  await page.goto("/rounds/new");

  await expect(page).toHaveURL("/login");
  await expect(page.locator("body[data-hydrated]")).toBeAttached();
});

// Signed in, /login sends a visitor home, so landing there proves the session.
async function expectSignedInAtHome(page: Page, role: Role) {
  await page.goto("/login");

  await expect(page).toHaveURL("/");
  await expect(page.locator("body[data-hydrated]")).toBeAttached();
  await expect(page.getByRole("button", { name: "Add match" })).toBeVisible();

  await page.getByRole("button", { name: "Toggle Sidebar" }).click();
  await expect(page.getByText(roles[role].name)).toBeVisible();
  await expect(page.getByText(roles[role].email)).toBeVisible();
}

test.describe("as a Player", () => {
  test.use({ role: "player" });

  test("lands on home signed in", async ({ page }) => {
    await expectSignedInAtHome(page, "player");
  });
});

test.describe("as a Scorer", () => {
  test.use({ role: "scorer" });

  test("lands on home signed in, with their Round to score", async ({
    page,
  }) => {
    await expectSignedInAtHome(page, "scorer");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("link", { name: "Play round" })).toBeVisible();
  });
});

test.describe("as a Platform Admin", () => {
  test.use({ role: "platformAdmin" });

  test("lands on home signed in, able to add a Tournament", async ({
    page,
  }) => {
    await expectSignedInAtHome(page, "platformAdmin");
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("button", { name: "Add tournament" }),
    ).toBeVisible();
  });
});
