import { expect, expectHydrated, test } from "./fixtures";

test.use({ role: "player" });

test("a Player sees where they stand and their recent Events", async ({
  page,
}) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Rory McEagle \(you\)/ }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: "Tournaments" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /^McEagle v Slice/ }),
  ).toBeVisible();
  await expectHydrated(page);
});
