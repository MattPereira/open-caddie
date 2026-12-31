import { mintSignInLink } from "./database";
import { expect, expectHydrated, test } from "./fixtures";
import { seededPath } from "./seed-routes";

const ASKED_PLAYER = { email: "panther@example.com", name: "Panther Woods" };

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

  await expect(page).toHaveURL(availability);
  await expectHydrated(page);
  await page.getByRole("button", { name: "Saturdays" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();

  await expect(page.getByText("Saved.")).toBeVisible();
  await page
    .getByRole("button", { name: /^Sat.*including you$/ })
    .first()
    .click();
  await expect(
    page.getByRole("listitem").filter({ hasText: ASKED_PLAYER.name }),
  ).toBeVisible();
});
