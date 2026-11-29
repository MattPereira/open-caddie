import { expect, test } from "./fixtures";

test.use({ role: "roundStarter" });

test("a Player starts a Round and a score they enter survives a reload", async ({
  page,
}) => {
  // No UI link leads here, so the test opens it directly.
  await page.goto("/rounds/new");
  await expect(page.locator("body[data-hydrated]")).toBeAttached();
  await expect(
    page.getByRole("heading", { level: 1, name: "Set up round" }),
  ).toBeVisible();

  await page.getByRole("radio", { name: "Casual" }).click();
  await page.getByRole("button", { name: "Date", exact: true }).click();
  await page.locator("[data-today] button").click();
  await page.getByRole("button", { name: "Course", exact: true }).click();
  await page.getByRole("option", { name: /Pebble Beach Golf Links/ }).click();
  await page
    .getByRole("combobox", { name: "Tees" })
    .selectOption("Blue — 6,801 yds");
  await page.getByRole("button", { name: "Start round" }).click();

  await expect(page).toHaveURL(/\/rounds\/\d+\/play$/);
  await expect(page.locator("body[data-hydrated]")).toBeAttached();

  // Pebble's first hole is a par 4, so the sheet has no Greenie section.
  await page
    .getByRole("button", { name: "Add score for Casey, hole 1" })
    .click();
  await page.getByRole("button", { name: /^4\s*Par/ }).click();
  // Scores save optimistically with no saved indicator, so wait on the server
  // action's response before reloading.
  const playPath = new URL(page.url()).pathname;
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === playPath,
  );
  await page.getByRole("button", { name: "Done" }).click();
  expect((await saved).ok()).toBe(true);

  await page.reload();
  await expect(
    page.getByRole("button", { name: "Edit Casey, hole 1, 4 strokes" }),
  ).toBeVisible();
});
