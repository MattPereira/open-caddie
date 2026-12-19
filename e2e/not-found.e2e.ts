import { expect, expectHydrated, test } from "./fixtures";

test.use({ role: "unattachedPlayer" });

test.describe("OS dark, app light", () => {
  test.use({ appTheme: "light", colorScheme: "dark" });

  for (const [missingPage, path] of [
    ["a missing tournament", "/tournaments/999999"],
    ["an unmatched URL", "/asdf"],
  ]) {
    test(`a Player at ${missingPage} sees the not-found page with a way home`, async ({
      page,
    }) => {
      await page.goto(path);
      await expect(page.locator("html")).toHaveClass(/\blight\b/);

      await expect(
        page.getByRole("link", { name: "Open Caddie", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { level: 1, name: "Page not found" }),
      ).toBeVisible();
      await expectHydrated(page);

      await page.getByRole("link", { name: "Go home" }).click();
      await expect(page).toHaveURL("/");
    });
  }
});
