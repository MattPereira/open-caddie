import { expect, expectHydrated, test } from "./fixtures";

test.use({ role: "player" });

test("a Player sees their Event and where they stand", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  for (const club of ["Mulligan Mafia", "Handicap Hustlers"]) {
    await expect(
      page.getByRole("link", { name: `Standings, ${club}` }),
    ).toBeVisible();
  }
  await expect(
    page.getByRole("link", { name: /Rory McEagle \(you\)/ }).first(),
  ).toBeVisible();
  await expectHydrated(page);
});
