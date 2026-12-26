import { expect, expectHydrated, test } from "./fixtures";

test.use({ role: "player" });

test("a Player sees their Event and where they stand", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: "Standings" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Rory McEagle \(you\)/ }).first(),
  ).toBeVisible();
  await expectHydrated(page);
});
