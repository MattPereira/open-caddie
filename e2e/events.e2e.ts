import { expect, test } from "./fixtures";
import { seededPath } from "./seed-routes";

test("a signed-out visitor opens a shared Tournament and sees its results", async ({
  page,
}) => {
  await page.goto(seededPath("Mulligan Mafia Tournament at Bethpage Black, "));

  await expect(
    page.getByRole("heading", { level: 1, name: "Tournament" }),
  ).toBeVisible();
  await expect(page.getByText("Mulligan Mafia · Season 2")).toBeVisible();
  await expect(page.getByText("Bethpage Black")).toBeVisible();

  // Leaderboard by net strokes: Phil's 63.9 net leads the nine Rounds.
  const leaderboard = page.getByRole("tabpanel", { name: "Rounds" });
  await expect(leaderboard.getByRole("link")).toHaveCount(9);
  await expect(leaderboard.getByRole("link").first()).toHaveText(
    "Phil Nickelson",
  );

  await expect(page.locator("body[data-hydrated]")).toBeAttached();
  await page.getByRole("tab", { name: "Winners" }).click();
  const winners = page.getByRole("tabpanel", { name: "Winners" });
  await expect(winners.getByRole("heading", { name: "Strokes" })).toBeVisible();
  await expect(winners.getByRole("img").first()).toHaveAccessibleName(
    "Phil Nickelson",
  );
  await expect(winners.getByRole("heading", { name: "Skins" })).toBeVisible();
});

test("a signed-out visitor opens a shared Match and sees its players and status", async ({
  page,
}) => {
  await page.goto(seededPath("Four-Ball Match at TPC Sawgrass"));

  await expect(
    page.getByRole("heading", { level: 1, name: "Match Play" }),
  ).toBeVisible();
  const match = page.getByRole("tabpanel", { name: "Match" });
  await expect(match.getByRole("heading", { name: "Four-Ball" })).toBeVisible();
  for (const player of [
    "Phil Nickelson",
    "Jon Ram",
    "Jordan Slice",
    "Rickie Fowleri",
  ]) {
    await expect(match.getByRole("img", { name: player })).toBeVisible();
  }

  // Six holes scored, one won by each side: all square on both sides.
  await expect(match.getByText("Team A")).toBeVisible();
  await expect(match.getByText("Team B")).toBeVisible();
  await expect(match.getByText("Thru 6")).toHaveCount(2);
  await expect(match.getByText("AS", { exact: true })).toHaveCount(2);
  await expect(page.locator("body[data-hydrated]")).toBeAttached();
});
