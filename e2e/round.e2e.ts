import { expect, expectHydrated, test } from "./fixtures";

test.use({ role: "unattachedPlayer" });

test("a Player starts a Round and a score they enter is there when the Round is opened again", async ({
  page,
}) => {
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

  await page
    .getByRole("button", { name: "Add score for Casey, hole 1" })
    .click();
  await page.getByRole("button", { name: /^4\s*Par/ }).click();
  await page.getByRole("button", { name: "Done" }).click();

  const again = await page.context().newPage();
  await expect(async () => {
    await again.goto(page.url());
    await expect(
      again.getByRole("button", { name: "Edit Casey, hole 1, 4 strokes" }),
    ).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 10_000 });
});
