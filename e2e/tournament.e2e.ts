import { expect, expectHydrated, test } from "./fixtures";

test.describe("as a Platform Admin", () => {
  test.use({ role: "platformAdmin" });

  test("creates a Tournament from the Tournaments list, and it opens", async ({
    page,
  }) => {
    await page.goto("/tournaments");
    await expectHydrated(page);
    await page.getByRole("link", { name: "Create Tournament" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "New Tournament" }),
    ).toBeVisible();

    await page
      .getByRole("combobox", { name: "Club" })
      .selectOption("Mulligan Mafia");
    const season = page.getByRole("combobox", { name: "Season" });
    await expect(season.getByRole("option")).toHaveText([
      "Season 2 (Current)",
      "Start Season 3",
    ]);
    await expect(season.locator("option:checked")).toHaveText(
      "Season 2 (Current)",
    );
    const note = page.getByText("Season 3 becomes the Current Season");
    await season.selectOption("Start Season 3");
    await expect(note).toBeVisible();
    await season.selectOption("Season 2 (Current)");
    await expect(note).toBeHidden();

    await page.getByRole("button", { name: "Create Tournament" }).click();
    await expect(page.getByText("Date is required")).toBeVisible();

    await page.getByRole("button", { name: "Date", exact: true }).click();
    await page.getByRole("button", { name: /^Today, / }).click();
    await page.getByRole("button", { name: "Course", exact: true }).click();
    await page.getByRole("option", { name: /Pebble Beach Golf Links/ }).click();
    await page
      .getByRole("combobox", { name: "Tees" })
      .selectOption("Blue, 6,801 yds");
    await page.getByRole("button", { name: "Create Tournament" }).click();

    await expect(page).toHaveURL(/\/tournaments\/\d+(\?|$)/);
    await expect(page.getByText("Mulligan Mafia · Season 2")).toBeVisible();
    await expect(page.getByText("Pebble Beach Golf Links")).toBeVisible();
  });
});

test.describe("as any other Player", () => {
  test.use({ role: "player" });

  test("can't create a Tournament", async ({ page }) => {
    await page.goto("/tournaments/new");

    await expect(page).toHaveURL("/tournaments");
    await expect(
      page.getByRole("heading", { level: 1, name: "Tournaments" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Create Tournament" }),
    ).toBeHidden();
  });
});
