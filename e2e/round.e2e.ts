import type { Page } from "@playwright/test";

import { expect, expectHydrated, test } from "./fixtures";

test.use({ role: "unattachedPlayer" });

async function openNewMatch(page: Page) {
  await page.goto("/matches");
  await expectHydrated(page);
  await page.getByRole("link", { name: "Create Match" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Create Match" }),
  ).toBeVisible();
}

async function choosePebbleBeach(page: Page) {
  await page.getByRole("button", { name: "Course", exact: true }).click();
  await page.getByRole("option", { name: /Pebble Beach Golf Links/ }).click();
  await page.getByRole("combobox", { name: "Tees" }).click();
  await page.getByRole("option", { name: "Blue, 6,801 yds" }).click();
}

async function createMatchWithJon(page: Page) {
  await page.getByRole("button", { name: "Add Player" }).click();
  await page.getByRole("combobox", { name: "Search Players" }).fill("jon ram");
  await page.getByRole("option", { name: /Jon Ram/ }).click();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page).toHaveURL(/\/matches\/\d+(\?|$)/);
}

test("a Player creates a Match from the Matches list, already in it themselves", async ({
  page,
}) => {
  await openNewMatch(page);
  await expect(
    page.getByRole("button", { name: /^Casey Divot/ }),
  ).toBeVisible();

  await choosePebbleBeach(page);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(
    page.getByText("Singles match play requires exactly 2 players."),
  ).toBeVisible();

  await createMatchWithJon(page);
  await expect(
    page.getByRole("heading", { level: 1, name: "Match Play" }),
  ).toBeVisible();
});

test("a score a Player enters is there when the Round is opened again", async ({
  page,
}) => {
  await openNewMatch(page);
  await choosePebbleBeach(page);
  await createMatchWithJon(page);
  await page.getByRole("link", { name: "Play round" }).click();

  await expect(page).toHaveURL(/\/rounds\/\d+\/play$/);
  await expectHydrated(page);

  await page
    .getByRole("button", { name: "Add score for Casey, hole 1" })
    .click();
  await page.getByRole("button", { name: /^4\s*Par/ }).click();
  await page.getByRole("button", { name: "Done" }).click();

  const again = await page.context().newPage();
  await expect(async () => {
    await again.goto(page.url());
    await expect(
      again.getByRole("button", { name: "Edit Casey, hole 1, 4 strokes" }),
    ).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 10_000 });
});
