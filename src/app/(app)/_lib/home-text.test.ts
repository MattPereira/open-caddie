import { describe, expect, it } from "vitest";

import {
  capitalized,
  friendlyDate,
  roundProgress,
  rowsAroundViewer,
  standingSummary,
} from "./home-text";

describe("friendlyDate", () => {
  it.each([
    ["2026-06-15", "today"],
    ["2026-06-16", "tomorrow"],
    ["2026-06-14", "yesterday"],
    ["2026-06-17", "Wednesday"],
    ["2026-06-21", "Sunday"],
    ["2026-06-22", "Mon, Jun 22"],
    ["2026-06-13", "Sat, Jun 13"],
    ["2025-06-13", "Fri, Jun 13, 2025"],
  ])("calls %s %s", (date, expected) => {
    expect(friendlyDate(date, "2026-06-15")).toBe(expected);
  });

  it("leaves the year off a date just across New Year", () => {
    expect(friendlyDate("2025-12-20", "2026-01-05")).toBe("Sat, Dec 20");
  });
});

describe("capitalized", () => {
  it("raises only the first letter", () => {
    expect(capitalized("yesterday")).toBe("Yesterday");
  });
});

describe("roundProgress", () => {
  it.each([
    [{ strokes: 0, toPar: 0, thru: 0 }, "No holes scored yet"],
    [{ strokes: 42, toPar: 6, thru: 9 }, "42 strokes, +6 thru 9"],
    [{ strokes: 36, toPar: 0, thru: 9 }, "36 strokes, even thru 9"],
    [{ strokes: 34, toPar: -2, thru: 9 }, "34 strokes, −2 thru 9"],
  ])("describes %j", (round, expected) => {
    expect(roundProgress(round)).toBe(expected);
  });
});

const row = (name: string, position: number, points: number, tied = false) => ({
  name,
  position,
  points,
  tied,
  isViewer: name === "Me",
});

describe("standingSummary", () => {
  it("counts the points to the next Player up", () => {
    expect(
      standingSummary([row("Ann", 1, 30), row("Bo", 2, 21), row("Me", 3, 20)]),
    ).toBe("3rd of 3, 1 point behind Bo");
  });

  it("looks past a Player on the same points", () => {
    expect(
      standingSummary([
        row("Ann", 1, 30),
        row("Bo", 2, 20, true),
        row("Me", 2, 20, true),
      ]),
    ).toBe("Tied 2nd of 3, 10 points behind Ann");
  });

  it("gives the leader's own points", () => {
    expect(standingSummary([row("Me", 1, 30), row("Bo", 2, 20)])).toBe(
      "1st of 2, 30 points",
    );
  });

  it("counts places past third", () => {
    const rows = ["Ann", "Bo", "Cy", "Me"].map((name, index) =>
      row(name, index + 1, 40 - index * 10),
    );
    expect(standingSummary(rows)).toBe("4th of 4, 10 points behind Cy");
  });

  it("says when the Player has none", () => {
    expect(standingSummary([row("Bo", 1, 20)])).toBe(
      "You have no points yet this Season.",
    );
  });
});

describe("rowsAroundViewer", () => {
  const names = (viewer: number) =>
    rowsAroundViewer(
      [0, 1, 2, 3, 4].map((n) => ({ n, isViewer: n === viewer })),
    ).map(({ n }) => n);

  it("puts the Player in the middle, or at an end of the table", () => {
    expect(names(2)).toEqual([1, 2, 3]);
    expect(names(0)).toEqual([0, 1, 2]);
    expect(names(4)).toEqual([2, 3, 4]);
  });

  it("shows the top three to a Player who isn't in it", () => {
    expect(names(-1)).toEqual([0, 1, 2]);
  });

  it("shows a table shorter than three whole", () => {
    expect(
      rowsAroundViewer([{ isViewer: false }, { isViewer: true }]),
    ).toHaveLength(2);
  });
});
