import type { Page } from "@playwright/test";

import { expect, expectHydrated, expectSignedInAs, test } from "./fixtures";
import { mintSignInLink, unreachableDatabaseOrigin } from "./database";
import { type Role, roles } from "./roles";
import { seededPath } from "./seed-routes";

test("a visitor signs in from a shared link and lands on the page it points to", async ({
  page,
  baseURL,
}) => {
  const shared = seededPath("Mulligan Mafia Tournament at Bethpage Black");
  await page.goto(shared);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  const returnTo = new URL(page.url()).searchParams.get("callbackUrl");
  expect(returnTo).toBe(shared);

  const link = mintSignInLink(roles.unattachedPlayer.email, baseURL);
  link.searchParams.set("callbackURL", shared);
  await page.goto(link.href);

  await expect(page).toHaveURL(new RegExp(`${shared}(\\?|$)`));
  await expect(
    page.getByRole("heading", { level: 1, name: "Tournament" }),
  ).toBeVisible();
});

test("a used-up sign-in link still remembers the page it was for", async ({
  page,
  request,
  baseURL,
}) => {
  const shared = seededPath("Mulligan Mafia Tournament at Bethpage Black");
  const link = mintSignInLink(roles.unattachedPlayer.email, baseURL);
  link.searchParams.set("callbackURL", shared);
  link.searchParams.set(
    "errorCallbackURL",
    `/login?callbackUrl=${encodeURIComponent(shared)}`,
  );
  await request.get(link.href, { maxRedirects: 0 });

  await page.goto(link.href);
  await expect(page).toHaveURL(/\/login\?.*error=INVALID_TOKEN/);
  await expect(
    page.getByText("That sign-in link no longer works"),
  ).toBeVisible();
  const failedLogin = page.url();

  await page.goto(mintSignInLink(roles.unattachedPlayer.email, baseURL).href);
  await page.goto(failedLogin);

  await expect(page).toHaveURL(new RegExp(`${shared}(\\?|$)`));
});

test.describe("signing out", () => {
  test.use({ role: "player" });

  test("holds until the next sign-in, even if a late response restores the session", async ({
    page,
    baseURL,
  }) => {
    await page.goto("/");
    await expectHydrated(page);
    const session = (await page.context().cookies()).filter(({ name }) =>
      /better-auth\.session_(token|data)$/.test(name),
    );
    expect(session.map(({ name }) => name).sort()).toEqual([
      "better-auth.session_data",
      "better-auth.session_token",
    ]);

    await page.getByRole("button", { name: "Toggle Sidebar" }).click();
    await page.getByRole("button", { name: roles.player.name }).click();
    await page.getByRole("menuitem", { name: "Log out" }).click();
    await expect(page).toHaveURL("/login");

    await page.goto("/players");
    await expect(page).toHaveURL("/login?callbackUrl=%2Fplayers");

    await page.context().addCookies(session);
    await page.goto("/players");
    await expect(page).toHaveURL("/login?callbackUrl=%2Fplayers");
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();

    await page.goto(mintSignInLink(roles.player.email, baseURL).href);
    await expectSignedInAtHome(page, "player");
  });
});

async function expectSignedInAtHome(page: Page, role: Role | undefined) {
  if (!role) throw new Error("Set a role with test.use({ role })");
  await page.goto("/login");

  await expect(page).toHaveURL("/");
  await expectHydrated(page);
  await expect(
    page.getByRole("button", { name: "Toggle theme" }),
  ).toBeVisible();
  await expectSignedInAs(page, role);
}

test.describe("as a Player", () => {
  test.use({ role: "player" });

  test("lands on home signed in", async ({ page, role }) => {
    await expectSignedInAtHome(page, role);
  });
});

test.describe("as a Player in a live Match", () => {
  test.use({ role: "liveMatchPlayer" });

  test("lands on home signed in, with their Round to score", async ({
    page,
    role,
  }) => {
    await expectSignedInAtHome(page, role);
    await expect(
      page.getByRole("link", { name: "Finish your round" }),
    ).toBeVisible();
  });
});

test.describe("as a Platform Admin", () => {
  test.use({ role: "platformAdmin" });

  test("lands on home signed in, able to create a Tournament", async ({
    page,
    role,
  }) => {
    await expectSignedInAtHome(page, role);
    await page.goto("/tournaments");
    await expect(
      page.getByRole("link", { name: "Create Tournament" }),
    ).toBeVisible();
  });
});

test.describe("signed in, with Postgres unreachable", () => {
  test("a fresh session opens a page from its cookie cache alone", async ({
    page,
    baseURL,
  }) => {
    await page.goto(mintSignInLink(roles.player.email, baseURL).href);
    await expect(page).toHaveURL("/");

    const response = await page.request.get(
      `${unreachableDatabaseOrigin}/matches/1`,
      { maxRedirects: 0 },
    );

    expect(response.status()).not.toBe(307);
    expect(response.headers().location).toBeUndefined();
  });
});
