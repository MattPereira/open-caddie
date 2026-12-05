import { describe, expect, it } from "vitest";
import {
  compareNullableNumbers,
  compareRoundsByScore,
  type ScoredRound,
} from "../index";

function round(
  lastName: string,
  scores: { netStrokes: number | null; totalStrokes: number },
): ScoredRound {
  return {
    playerId: lastName.toLowerCase(),
    firstName: null,
    lastName,
    username: null,
    ...scores,
  };
}

const names = (rounds: ScoredRound[]) => rounds.map((r) => r.lastName);

describe("Ranking Rounds by score", () => {
  it("orders Rounds without net strokes by Player, ignoring gross", () => {
    const anderson = round("Anderson", { netStrokes: null, totalStrokes: 10 });
    const boomer = round("Boomer", { netStrokes: null, totalStrokes: 5 });

    expect(names([boomer, anderson].sort(compareRoundsByScore))).toEqual([
      "Anderson",
      "Boomer",
    ]);
  });

  it("puts a Round without net strokes after one with them", () => {
    const anderson = round("Anderson", { netStrokes: null, totalStrokes: 5 });
    const boomer = round("Boomer", { netStrokes: 80, totalStrokes: 90 });

    expect(compareRoundsByScore(anderson, boomer)).toBeGreaterThan(0);
    expect(compareRoundsByScore(boomer, anderson)).toBeLessThan(0);
  });
});

describe("Comparing nullable numbers", () => {
  it("treats two missing numbers as equal", () => {
    expect(compareNullableNumbers(null, null)).toBe(0);
  });

  it("puts a missing number last", () => {
    expect(compareNullableNumbers(null, 3)).toBeGreaterThan(0);
    expect(compareNullableNumbers(3, null)).toBeLessThan(0);
  });
});
