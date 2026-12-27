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
      page.getByRole("heading", { level: 1, name: "Create Tournament" }),
    ).toBeVisible();

    await page.getByRole("combobox", { name: "Club" }).click();
    await page.getByRole("option", { name: "Mulligan Mafia" }).click();
    const season = page.getByRole("combobox", { name: "Season" });
    await expect(season).toHaveText("Season 2 (Current)");
    const note = page.getByText("Season 3 becomes the Current Season");
    await season.click();
    await expect(page.getByRole("option")).toHaveText([
      "Season 2 (Current)",
      "Start Season 3",
    ]);
    await page.getByRole("option", { name: "Start Season 3" }).click();
    await expect(note).toBeVisible();
    await season.click();
    await page.getByRole("option", { name: "Season 2 (Current)" }).click();
    await expect(note).toBeHidden();

    await page.getByRole("button", { name: "Create", exact: true }).click();
    await expect(page.getByText("Date is required")).toBeVisible();

    await page.getByRole("button", { name: "Date", exact: true }).click();
    await page.getByRole("button", { name: /^Today, / }).click();
    await page.getByRole("button", { name: "Course", exact: true }).click();
    await page.getByRole("option", { name: /Pebble Beach Golf Links/ }).click();
    await page.getByRole("combobox", { name: "Tees" }).click();
    await page.getByRole("option", { name: "Blue, 6,801 yds" }).click();
    await page.getByRole("button", { name: "Create", exact: true }).click();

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
