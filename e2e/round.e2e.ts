import type { Page } from "@playwright/test";

import { expect, expectHydrated, test } from "./fixtures";

test.use({ role: "unattachedPlayer" });

async function openNew(page: Page) {
  await page.goto("/");
  await expectHydrated(page);
  await page.getByRole("link", { name: "New", exact: true }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "New" }),
  ).toBeVisible();
}

async function choosePebbleBeach(page: Page) {
  await page.getByRole("button", { name: "Course", exact: true }).click();
  await page.getByRole("option", { name: /Pebble Beach Golf Links/ }).click();
  await page
    .getByRole("combobox", { name: "Tees" })
    .selectOption("Blue, 6,801 yds");
}

test("a Player creates a Match from the header, already in it themselves", async ({
  page,
}) => {
  await openNew(page);
  await expect(page.getByRole("radio", { name: "Match" })).toBeChecked();
  await expect(
    page.getByRole("button", { name: /^Casey Divot/ }),
  ).toBeVisible();

  await choosePebbleBeach(page);
  await page.getByRole("button", { name: "Create Match" }).click();
  await expect(
    page.getByText("Singles match play requires exactly 2 players."),
  ).toBeVisible();

  await page.getByRole("button", { name: "Add Player" }).click();
  await page.getByRole("combobox", { name: "Search Players" }).fill("rory");
  await page.getByRole("option", { name: /Rory McEagle/ }).click();
  await page.getByRole("button", { name: "Create Match" }).click();

  await expect(page).toHaveURL(/\/matches\/\d+(\?|$)/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Match Play" }),
  ).toBeVisible();
});

test("a Player starts a Round and a score they enter is there when the Round is opened again", async ({
  page,
}) => {
  await openNew(page);
  await page.getByRole("radio", { name: "Casual Round" }).click();
  await choosePebbleBeach(page);
  await page.getByRole("button", { name: "Start Round" }).click();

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
