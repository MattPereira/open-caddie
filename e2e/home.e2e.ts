import { expect, test } from "./fixtures";

test("a signed-out visitor sees the home page", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { level: 1, name: "Open Caddie" }),
  ).toBeVisible();
  await expect(
    page.getByText("Club events that count toward season long standings"),
  ).toBeVisible();
  await expect(page.locator("body[data-hydrated]")).toBeAttached();
});
