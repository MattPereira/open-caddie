import type { Page } from "@playwright/test";

import { expect, expectHydrated, expectSignedInAs, test } from "./fixtures";
import { mintSignInLink } from "./database";
import { roles } from "./roles";

function banner(page: Page) {
  return page.getByRole("complementary", { name: "Viewing as a Player" });
}

async function openPlayer(page: Page, name: string) {
  await page.goto("/players");
  await page.getByRole("link", { name }).first().click();
  await expect(page.getByText("Averages", { exact: true })).toBeVisible();
  await expectHydrated(page);
}

test("a Platform Admin views the app as a Player, then stops on the page they left", async ({
  page,
  baseURL,
}) => {
  await page.goto(mintSignInLink(roles.platformAdmin.email, baseURL).href);
  await openPlayer(page, roles.player.name);
  const pageTheyLeft = page.url();

  await page.getByRole("button", { name: "View as this Player" }).click();
  await expect(page).toHaveURL("/");
  await expect(banner(page)).toContainText(`Viewing as ${roles.player.name}`);
  await expectSignedInAs(page, "player");

  await openPlayer(page, roles.player.name);
  await expect(banner(page)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "View as this Player" }),
  ).toBeHidden();

  await page.goto("/tournaments");
  await expectHydrated(page);
  await banner(page).getByRole("button", { name: "Stop" }).click();
  await expect(page).toHaveURL(pageTheyLeft);
  await expect(banner(page)).toBeHidden();
  await expectSignedInAs(page, "platformAdmin");
});

test("a Platform Admin isn't offered to view the app as themselves", async ({
  page,
  baseURL,
}) => {
  await page.goto(mintSignInLink(roles.platformAdmin.email, baseURL).href);
  await openPlayer(page, roles.platformAdmin.name);

  await expect(
    page.getByRole("button", { name: "View as this Player" }),
  ).toBeHidden();
});
