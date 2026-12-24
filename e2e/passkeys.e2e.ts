import type { Page } from "@playwright/test";

import { expect, expectHydrated, expectSignedInAs, test } from "./fixtures";
import { mintSignInLink } from "./database";
import { type Role, roles } from "./roles";

async function addDeviceWithScreenLock(page: Page) {
  const device = await page.context().newCDPSession(page);
  await device.send("WebAuthn.enable");
  const { authenticatorId } = await device.send(
    "WebAuthn.addVirtualAuthenticator",
    {
      options: {
        protocol: "ctap2",
        transport: "internal",
        hasResidentKey: true,
        // oxlint-disable-next-line local/player-domain-term -- WebAuthn authenticator options
        hasUserVerification: true,
        // oxlint-disable-next-line local/player-domain-term -- WebAuthn authenticator options
        isUserVerified: true,
        automaticPresenceSimulation: false,
      },
    },
  );
  return {
    unlock: (enabled: boolean) =>
      device.send("WebAuthn.setAutomaticPresenceSimulation", {
        authenticatorId,
        enabled,
      }),
  };
}

async function openProfile(page: Page, role: Role) {
  await page.goto("/players");
  await page.getByRole("link", { name: roles[role].name }).first().click();
  await expect(page.getByText("Averages", { exact: true })).toBeVisible();
  await expectHydrated(page);
}

function removeButtons(page: Page) {
  return page.getByRole("button", { name: /^Remove / });
}

async function addPasskey(page: Page) {
  const before = await removeButtons(page).count();
  await page.getByRole("button", { name: "Add a passkey" }).click();
  await expect(removeButtons(page)).toHaveCount(before + 1);
}

async function logOut(page: Page, role: Role) {
  await page.getByRole("button", { name: "Toggle Sidebar" }).click();
  await page.getByRole("button", { name: roles[role].name }).click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await expect(page).toHaveURL("/login");
}

test("a Player adds a passkey, signs in with it, and can't once it's removed", async ({
  page,
  baseURL,
}) => {
  const device = await addDeviceWithScreenLock(page);
  await page.goto(mintSignInLink(roles.player.email, baseURL).href);

  await openProfile(page, "player");
  await page.getByRole("button", { name: "Add a passkey" }).click();
  await expect(page.getByRole("button", { name: "Adding..." })).toBeVisible();
  await logOut(page, "player");

  await page.goto(mintSignInLink(roles.player.email, baseURL).href);
  await openProfile(page, "player");
  await device.unlock(true);
  await addPasskey(page);
  await page.getByRole("button", { name: "Add a passkey" }).click();
  await expect(
    page.getByText("This device already has a passkey for you."),
  ).toBeVisible();
  await device.unlock(false);
  await logOut(page, "player");

  await page.goto("/login?callbackUrl=%2Fplayers");
  await expectHydrated(page);
  await device.unlock(true);
  await page.getByRole("button", { name: "Sign in with a passkey" }).click();
  await expect(page).toHaveURL("/players");
  await expectSignedInAs(page, "player");
  await device.unlock(false);

  await openProfile(page, "player");
  const before = await removeButtons(page).count();
  await removeButtons(page).last().click();
  await expect(removeButtons(page)).toHaveCount(before - 1);
  await logOut(page, "player");

  await expectHydrated(page);
  await expect(
    page
      .getByRole("button", { name: "Sign in with a passkey" })
      .getByText("Last used"),
  ).toBeVisible();
  await device.unlock(true);
  await page.getByRole("button", { name: "Sign in with a passkey" }).click();
  await expect(
    page.getByText("That passkey no longer works here."),
  ).toBeVisible();
  await expect(page).toHaveURL("/login");
});

test("the email field's suggestions sign a Player in with a passkey", async ({
  page,
  baseURL,
}) => {
  const device = await addDeviceWithScreenLock(page);
  await page.goto(mintSignInLink(roles.unattachedPlayer.email, baseURL).href);
  await openProfile(page, "unattachedPlayer");
  await device.unlock(true);
  await addPasskey(page);
  await device.unlock(false);
  await logOut(page, "unattachedPlayer");

  await device.unlock(true);
  await page.goto("/login");

  await expect(page).toHaveURL("/");
  await expectSignedInAs(page, "unattachedPlayer");
});

test("nobody sees another Player's passkeys", async ({ page, baseURL }) => {
  await page.goto(mintSignInLink(roles.platformAdmin.email, baseURL).href);
  await openProfile(page, "player");

  await expect(page.getByText("Passkeys", { exact: true })).toBeHidden();
});
