import { mintSignInLink } from "./database";
import { expect, expectHydrated, test } from "./fixtures";
import { seededPath } from "./seed-routes";

const ASKED_PLAYER = { email: "panther@example.com" };

test("a signed-out Player answers from an Availability email's link", async ({
  page,
  baseURL,
}) => {
  const availability = seededPath("Mulligan Mafia Availability Request");
  const requestId = availability.split("/").at(-1) ?? "";
  const token = mintSignInLink(ASKED_PLAYER.email, baseURL).searchParams.get(
    "token",
  );
  const link = `/availability/continue?${new URLSearchParams({ request: requestId, token: token ?? "" })}`;

  await page.goto(link);
  await expectHydrated(page);
  await expect(
    page.getByRole("heading", {
      name: "Tell the Club which days you can play golf",
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page).toHaveURL((url) => url.pathname === availability);
  await expectHydrated(page);
  await page.getByRole("button", { name: "Saturdays" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();

  await expect(page.getByRole("link", { name: "Go to Home" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^Sat.*including you$/ }).first(),
  ).toBeVisible();
});
