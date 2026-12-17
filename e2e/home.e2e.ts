import { expect, expectHydrated, test } from "./fixtures";

test.use({ role: "unattachedPlayer" });

test("a Player sees the home page", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { level: 1, name: "Open Caddie" }),
  ).toBeVisible();
  await expect(
    page.getByText("Club events that count toward season long standings"),
  ).toBeVisible();
  await expectHydrated(page);
});
