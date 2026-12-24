import type { Page } from "@playwright/test";

import { expect, expectHydrated, expectSignedInAs, test } from "./fixtures";
import { mintSignInLink } from "./database";
import { type Role, roles } from "./roles";

test.use({ hasScreenLock: true });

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

async function turnOffPasskeySuggestions(page: Page) {
  await page.addInitScript(() => {
    PublicKeyCredential.isConditionalMediationAvailable = async () => false;
  });
}

function passkeyPrompt(page: Page) {
  return page.getByRole("dialog", {
    name: "Next time, sign in with your face or fingerprint",
  });
}

async function signInByLink(
  page: Page,
  role: Role,
  baseURL: string | undefined,
) {
  await page.goto(mintSignInLink(roles[role].email, baseURL).href);
  await expect(page).toHaveURL("/");
}

async function answerNotNow(page: Page) {
  await passkeyPrompt(page).getByRole("button", { name: "Not now" }).click();
  await expect(passkeyPrompt(page)).toBeHidden();
}

async function expectNoPrompt(page: Page) {
  await expectHydrated(page);
  await page.evaluate(() =>
    PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(),
  );
  await expect(page.getByRole("dialog")).toHaveCount(0);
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
  await turnOffPasskeySuggestions(page);
  const device = await addDeviceWithScreenLock(page);
  await signInByLink(page, "player", baseURL);
  await answerNotNow(page);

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
  await signInByLink(page, "unattachedPlayer", baseURL);
  await answerNotNow(page);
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

function signInButtons(page: Page) {
  return page.getByRole("main").getByRole("button");
}

test("the login page leads with the passkey only while the device has one", async ({
  page,
  baseURL,
}) => {
  await turnOffPasskeySuggestions(page);
  const device = await addDeviceWithScreenLock(page);
  await page.goto("/login");
  await expect(signInButtons(page)).toHaveText([
    "Sign in with Google",
    "Sign in with a passkey",
    "Email me a code",
  ]);

  await signInByLink(page, "liveMatchPlayer", baseURL);
  await answerNotNow(page);
  await openProfile(page, "liveMatchPlayer");
  await device.unlock(true);
  await addPasskey(page);
  await device.unlock(false);
  await logOut(page, "liveMatchPlayer");

  await expect(signInButtons(page)).toHaveText([
    "Sign in with a passkey",
    "Sign in with Google",
    "Email me a codeLast used",
  ]);

  await signInByLink(page, "liveMatchPlayer", baseURL);
  await openProfile(page, "liveMatchPlayer");
  const before = await removeButtons(page).count();
  await removeButtons(page).last().click();
  await expect(removeButtons(page)).toHaveCount(before - 1);
  await logOut(page, "liveMatchPlayer");
  await expectHydrated(page);
  await device.unlock(true);
  await page.getByRole("button", { name: "Sign in with a passkey" }).click();
  await expect(
    page.getByText("That passkey no longer works here."),
  ).toBeVisible();
  await expect(signInButtons(page).first()).toHaveText(
    "Sign in with a passkey",
  );
  await device.unlock(false);

  await page.reload();
  await expect(signInButtons(page)).toHaveText([
    "Sign in with Google",
    "Sign in with a passkey",
    "Email me a codeLast used",
  ]);
});

test("nobody sees another Player's passkeys", async ({ page, baseURL }) => {
  await addDeviceWithScreenLock(page);
  await signInByLink(page, "platformAdmin", baseURL);
  await answerNotNow(page);
  await openProfile(page, "player");

  await expect(page.getByText("Passkeys", { exact: true })).toBeHidden();
});

function setupRow(page: Page) {
  return page.getByRole("region", { name: "Faster sign-in" });
}

test("a Player who answers Not now can still set up from the home page", async ({
  page,
  baseURL,
}) => {
  const device = await addDeviceWithScreenLock(page);
  await signInByLink(page, "liveMatchPlayer", baseURL);
  await answerNotNow(page);
  await page.reload();
  await expect(setupRow(page)).toBeVisible();
  await expectNoPrompt(page);

  await device.unlock(true);
  await setupRow(page).getByRole("button", { name: "Set it up" }).click();
  await passkeyPrompt(page).getByRole("button", { name: "Set it up" }).click();
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(setupRow(page)).toBeHidden();
  await device.unlock(false);

  await page.getByRole("button", { name: "Toggle Sidebar" }).click();
  await page.getByRole("button", { name: roles.liveMatchPlayer.name }).click();
  await page.getByRole("menuitem", { name: "Passkeys" }).click();
  await expect(page).toHaveURL(/#passkeys$/);
  await removeButtons(page).click();
  await expect(removeButtons(page)).toHaveCount(0);
});

test("signing in with a passkey made from the prompt brings no prompt", async ({
  page,
  baseURL,
}) => {
  await turnOffPasskeySuggestions(page);
  const device = await addDeviceWithScreenLock(page);
  await signInByLink(page, "liveMatchPlayer", baseURL);
  await device.unlock(true);
  await passkeyPrompt(page).getByRole("button", { name: "Set it up" }).click();
  await expect(
    page.getByRole("dialog", { name: "You're all set" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await device.unlock(false);
  await logOut(page, "liveMatchPlayer");

  await expectHydrated(page);
  await page.evaluate(() => localStorage.clear());
  await device.unlock(true);
  await page.getByRole("button", { name: "Sign in with a passkey" }).click();
  await expect(page).toHaveURL("/");

  await expectNoPrompt(page);
});

test("a passkey added from the profile page silences the prompt", async ({
  page,
  baseURL,
}) => {
  const device = await addDeviceWithScreenLock(page);
  await signInByLink(page, "liveMatchPlayer", baseURL);
  await answerNotNow(page);
  await openProfile(page, "liveMatchPlayer");
  await device.unlock(true);
  await addPasskey(page);
  await device.unlock(false);
  await logOut(page, "liveMatchPlayer");

  await signInByLink(page, "liveMatchPlayer", baseURL);

  await expectNoPrompt(page);
});
