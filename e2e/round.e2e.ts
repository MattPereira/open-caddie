import { expect, expectHydrated, test } from "./fixtures";

test.use({ role: "unattachedPlayer" });

test("a Player starts a Round and a score they enter is there when the Round is opened again", async ({
  page,
}) => {
  // No UI link leads here, so the test opens it directly.
  await page.goto("/rounds/new");
  await expectHydrated(page);
  await expect(
    page.getByRole("heading", { level: 1, name: "Set up round" }),
  ).toBeVisible();

  await page.getByRole("radio", { name: "Casual" }).click();
  await page.getByRole("button", { name: "Date", exact: true }).click();
  await page.getByRole("button", { name: /^Today, / }).click();
  await page.getByRole("button", { name: "Course", exact: true }).click();
  await page.getByRole("option", { name: /Pebble Beach Golf Links/ }).click();
  await page
    .getByRole("combobox", { name: "Tees" })
    .selectOption("Blue — 6,801 yds");
  await page.getByRole("button", { name: "Start round" }).click();

  await expect(page).toHaveURL(/\/rounds\/\d+\/play$/);
  await expectHydrated(page);

  // Pebble's first hole is a par 4, so the sheet has no Greenie section.
  await page
    .getByRole("button", { name: "Add score for Casey, hole 1" })
    .click();
  await page.getByRole("button", { name: /^4\s*Par/ }).click();
  await page.getByRole("button", { name: "Done" }).click();

  // The score shows at once, saved or not, and nothing on the page says when
  // it saves. So a second tab polls until it opens the Round with the score.
  // Reloading this page instead could abort the save in flight.
  const again = await page.context().newPage();
  await expect(async () => {
    await again.goto(page.url());
    await expect(
      again.getByRole("button", { name: "Edit Casey, hole 1, 4 strokes" }),
    ).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 10_000 });
});
