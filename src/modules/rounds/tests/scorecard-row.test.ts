import { describe, expect, it } from "vitest";

import { HOLE_NUMBERS } from "@/modules/courses";
import { toRoundScoreRow, type RoundScoresTableRound } from "@/modules/rounds";

function round(
  overrides: Partial<RoundScoresTableRound> = {},
): RoundScoresTableRound {
  return {
    id: 1,
    firstName: "Ada",
    lastName: "Byron",
    username: "ada",
    image: null,
    recordedStrokesCount: 18,
    recordedPuttsCount: 18,
    totalStrokes: 81,
    totalPutts: 36,
    playingHandicap: null,
    netStrokes: null,
    scores: HOLE_NUMBERS.map((hole) => ({
      hole,
      par: 4,
      strokes: hole <= 9 ? 4 : 5,
      putts: 2,
    })),
    greenies: [],
    ...overrides,
  };
}

describe("scorecard row", () => {
  it("names the Player and totals each nine", () => {
    const input = round();
    const row = toRoundScoreRow(input);

    expect(row.round).toBe(input);
    expect(row).toMatchObject({ playerName: "Ada Byron", initials: "AB" });
    expect(row.pars).toEqual(Array(18).fill(4));
    expect(row.metrics.strokes).toEqual({
      scores: [...Array(9).fill(4), ...Array(9).fill(5)],
      out: 36,
      in: 45,
      total: 81,
    });
    expect(row.metrics.putts).toEqual({
      scores: Array(18).fill(2),
      out: 18,
      in: 18,
      total: 36,
    });
  });

  it("lines scores up by hole and leaves the rest blank", () => {
    const row = toRoundScoreRow(
      round({
        scores: [
          { hole: 3, par: 3, strokes: 2, putts: null },
          { hole: 1, par: 5, strokes: 6, putts: null },
        ],
        recordedStrokesCount: 2,
        recordedPuttsCount: 0,
        totalStrokes: 8,
        totalPutts: 0,
      }),
    );

    expect(row.pars.slice(0, 4)).toEqual([5, null, 3, null]);
    expect(row.metrics.strokes.scores.slice(0, 4)).toEqual([6, null, 2, null]);
    expect(row.metrics.strokes).toMatchObject({ out: 8, in: null, total: 8 });
    expect(row.metrics.putts).toEqual({
      scores: Array(18).fill(null),
      out: null,
      in: null,
      total: null,
    });
  });
});
