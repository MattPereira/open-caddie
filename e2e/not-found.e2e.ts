import { expect, test } from "./fixtures";
import { setAppTheme, setOsColorScheme } from "./theme";

// OS dark with app light is the combination #234 rendered blank.
test.describe("OS dark, app light", () => {
  test.beforeEach(async ({ page }) => {
    await setOsColorScheme(page, "dark");
    await setAppTheme(page, "light");
  });

  for (const [what, path] of [
    ["a missing tournament", "/tournaments/999999"],
    ["an unmatched URL", "/asdf"],
  ]) {
    test(`a visitor to ${what} sees the not-found page with a way home`, async ({
      page,
    }) => {
      await page.goto(path);

      // The app header has no banner landmark (it sits inside the sidebar
      // inset's <main>), so its wordmark and sign-in link are found page-wide.
      await expect(
        page.getByRole("link", { name: "Open Caddie", exact: true }),
      ).toBeVisible();
      await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
      await expect(
        page.getByRole("heading", { level: 1, name: "Page not found" }),
      ).toBeVisible();
      const home = page.getByRole("link", { name: "Go home" });
      await expect(home).toBeVisible();
      await expect(home).toHaveAttribute("href", "/");
      await expect(page.locator("body[data-hydrated]")).toBeAttached();
    });
  }
});
