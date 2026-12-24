import type { Page } from "@playwright/test";

import { E2E_GOOGLE_CLIENT_ID, mintSignInLink } from "./database";
import { expect, expectHydrated, test } from "./fixtures";
import { roles } from "./roles";

const GOOGLE_SCRIPT = "https://accounts.google.com/gsi/client";
const ONE_TAP_ENDPOINT = "**/api/auth/one-tap/callback";

const FAKE_GOOGLE_SCRIPT = `
  let options;
  let prompt;
  window.google = { accounts: { id: {
    initialize: (given) => { options = given; },
    prompt: () => {
      prompt = document.createElement("button");
      prompt.textContent = "Continue as Pat, " + options.client_id;
      prompt.style = "position:fixed;top:0;right:0;z-index:9999";
      prompt.onclick = () => {
        prompt.remove();
        options.callback({ credential: "not-a-google-token" });
      };
      document.body.append(prompt);
    },
    cancel: () => prompt?.remove(),
  } } };
`;

async function fakeGoogle(page: Page) {
  await page.context().route(GOOGLE_SCRIPT, (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: FAKE_GOOGLE_SCRIPT,
    }),
  );
}

function prompt(page: Page) {
  return page.getByRole("button", {
    name: `Continue as Pat, ${E2E_GOOGLE_CLIENT_ID}`,
  });
}

function recordScriptRequests(page: Page) {
  const pages: string[] = [];
  page.on("request", (request) => {
    if (request.url() === GOOGLE_SCRIPT) pages.push(page.url());
  });
  return pages;
}

test("the login page works as before when Google's script can't load", async ({
  page,
}) => {
  const logged: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") logged.push(message.text());
  });
  const blocked = page.waitForEvent("requestfailed", {
    predicate: (request) => request.url() === GOOGLE_SCRIPT,
  });

  await page.goto("/login");
  await blocked;
  await expectHydrated(page);

  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  await page.getByRole("textbox", { name: "Email" }).fill("nobody@example.com");
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(
    page.getByText("No account for this email. Check the spelling."),
  ).toBeVisible();
  expect(
    logged.filter((text) => !text.includes("net::ERR_NAME_NOT_RESOLVED")),
  ).toEqual([]);
});

test("a refused tap says so and leaves the login page usable", async ({
  page,
}) => {
  await fakeGoogle(page);
  await page.route(ONE_TAP_ENDPOINT, (route) =>
    route.fulfill({
      status: 403,
      json: { code: "AccessDenied", email: "stranger@example.com" },
    }),
  );
  await page.goto("/login");

  await prompt(page).click();

  await expect(
    page.getByText("No account found for stranger@example.com"),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Sign in with Google" }),
  ).toBeEnabled();
});

test("a tap the real endpoint can't verify signs nobody in", async ({
  page,
}) => {
  await fakeGoogle(page);
  await page.goto("/login");
  const answer = page.waitForResponse(ONE_TAP_ENDPOINT);

  await prompt(page).click();

  expect((await answer).status()).toBe(400);
  await expect(page.getByText("We couldn't sign you in")).toBeVisible();
  await expect(page).toHaveURL("/login");
});

test("Google's script loads on the login page only, and again after a log out", async ({
  page,
  baseURL,
}) => {
  await fakeGoogle(page);
  const requestedOn = recordScriptRequests(page);
  await page.goto("/login");
  await expect(prompt(page)).toBeVisible();
  expect(requestedOn).toEqual([`${baseURL}/login`]);

  await page.goto(mintSignInLink(roles.player.email, baseURL).href);
  await expect(page).toHaveURL("/");
  await expectHydrated(page);
  expect(requestedOn).toEqual([`${baseURL}/login`]);
  await page.getByRole("button", { name: "Toggle Sidebar" }).click();
  await page.getByRole("button", { name: roles.player.name }).click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await expect(page).toHaveURL("/login");
  await page.reload();

  await expect(prompt(page)).toBeVisible();
  expect(new Set(requestedOn)).toEqual(new Set([`${baseURL}/login`]));
});

test("Google's script stays off a device whose login page leads with a passkey", async ({
  page,
  baseURL,
}) => {
  await fakeGoogle(page);
  const requestedOn = recordScriptRequests(page);
  await page
    .context()
    .addCookies([{ name: "passkey-on-device", value: "1", url: baseURL }]);

  await page.goto("/login", { waitUntil: "networkidle" });

  await expect(page.getByRole("main").getByRole("button").first()).toHaveText(
    "Sign in with a passkey",
  );
  await expect(prompt(page)).toHaveCount(0);
  expect(requestedOn).toEqual([]);
});
