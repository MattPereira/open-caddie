import { unreachableDatabaseOrigin } from "./database";
import { expect, expectHydrated, test } from "./fixtures";

test.use({ baseURL: unreachableDatabaseOrigin });

test.describe("signed out, with Postgres unreachable", () => {
  test("home is the login page, with no way into the app", async ({ page }) => {
    await page.goto("/");

    await expect(page).toHaveURL("/login");
    await expectHydrated(page);
    await expect(page).toHaveTitle("Open Caddie");
    await expect(
      page.getByRole("heading", { level: 1, name: "Open Caddie" }),
    ).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Email" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Toggle Sidebar" }),
    ).toHaveCount(0);
    await expect(page.getByRole("link")).toHaveCount(0);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      /\/opengraph-image\?/,
    );
  });

  for (const path of [
    "/matches/1",
    "/matches/1/opengraph-image",
    "/tournaments/1",
    "/tournaments/1/opengraph-image",
    "/rounds/1",
    "/players/1",
  ]) {
    test(`${path} redirects to /login, remembering it`, async ({ request }) => {
      const response = await request.get(path, { maxRedirects: 0 });

      expect(response.status()).toBe(307);
      expect(
        new URL(response.headers().location, unreachableDatabaseOrigin).href,
      ).toBe(
        `${unreachableDatabaseOrigin}/login?callbackUrl=${encodeURIComponent(path)}`,
      );
    });
  }

  for (const [path, status, contentType] of [
    ["/opengraph-image", 200, "image/png"],
    ["/icon", 200, "image/png"],
    ["/apple-icon", 200, "image/png"],
    ["/pwa-icons/circle-192", 200, "image/png"],
    ["/google.svg", 200, "image/svg+xml"],
    ["/manifest.webmanifest", 200, "application/manifest+json"],
    ["/robots.txt", 200, "text/plain"],
    ["/api/auth/session", 200, "application/json"],
    ["/api/cron/course-scorecard-import-cleanup", 401, "text/plain"],
  ] as const) {
    test(`${path} answers for itself`, async ({ request }) => {
      const response = await request.get(path, { maxRedirects: 0 });

      expect(response.status()).toBe(status);
      expect(response.headers()["content-type"]).toContain(contentType);
    });
  }
});

test.describe("signed in, with Postgres unreachable", () => {
  test.use({ role: "player" });

  test("opening a page still renews the session", async ({ request }) => {
    const response = await request.get("/matches/1", { maxRedirects: 0 });

    expect(response.headers().location).toBeUndefined();
    const renewed = response
      .headersArray()
      .filter(
        ({ name, value }) =>
          name.toLowerCase() === "set-cookie" &&
          value.startsWith("authjs.session-token="),
      );
    expect(renewed).toHaveLength(1);
    const expires = /Expires=([^;]+)/i.exec(renewed[0].value)?.[1] ?? "";
    const days = (Date.parse(expires) - Date.now()) / (24 * 60 * 60 * 1000);
    expect(days).toBeGreaterThan(399);
    expect(days).toBeLessThanOrEqual(400);
  });
});
