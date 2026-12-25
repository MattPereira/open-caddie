import { describe, expect, it } from "vitest";

import { summarizeMatch } from "./match-summary";

const holes = Array.from({ length: 18 }, (_, index) => ({
  hole: index + 1,
  strokeIndex: index + 1,
}));

function round(id: number, name: string, strokes: number[]) {
  return {
    id,
    name,
    playerId: name,
    kind: "match" as const,
    playingHandicap: 0,
    recordedStrokesCount: strokes.length,
    scores: strokes.map((value, index) => ({
      hole: index + 1,
      strokes: value,
    })),
  };
}

const fours = (count: number) => Array.from({ length: count }, () => 4);

function singles(ann: number[], bo: number[]) {
  return summarizeMatch({
    format: "singles_match_play",
    rounds: [round(1, "Ann", ann), round(2, "Bo", bo)],
    holes,
  });
}

describe("summarizeMatch", () => {
  it("names the format before anyone scores", () => {
    expect(singles([], [])).toEqual({
      title: "Ann v Bo",
      outcome: "Singles",
    });
  });

  it("gives the lead during play", () => {
    expect(singles([3, 4], [4, 4]).outcome).toBe("Ann 1 up");
    expect(singles([4, 4], [4, 4]).outcome).toBe("All square");
  });

  it("gives the margin of a Match won early", () => {
    expect(
      singles([...Array(10).fill(3), ...fours(8)], fours(18)).outcome,
    ).toBe("Ann won 10 & 8");
  });

  it("gives the margin of a Match won on the last hole", () => {
    expect(singles([...fours(17), 5], fours(18)).outcome).toBe("Bo won 1 up");
  });

  it("calls a level finish halved", () => {
    expect(singles(fours(18), fours(18)).outcome).toBe("Halved");
  });

  it("joins the names of a Match Team", () => {
    const rounds = ["Ann", "Bo", "Cy", "Di"].map((name, index) =>
      round(index + 1, name, [index < 2 ? 3 : 4]),
    );
    expect(
      summarizeMatch({
        format: "four_ball_match_play",
        rounds,
        teams: [
          { id: 1, rounds: rounds.slice(0, 2) },
          { id: 2, rounds: rounds.slice(2) },
        ],
        holes,
      }),
    ).toEqual({ title: "Ann & Bo v Cy & Di", outcome: "Ann & Bo 1 up" });
  });

  it("lists the Players of a Three-Ball, which has no single result", () => {
    expect(
      summarizeMatch({
        format: "three_ball_match_play",
        rounds: [
          round(1, "Ann", [3]),
          round(2, "Bo", [4]),
          round(3, "Cy", [4]),
        ],
        holes,
      }),
    ).toEqual({ title: "Ann v Bo v Cy", outcome: "Three-Ball" });
  });

  it("falls back to the format once every Round is deleted", () => {
    expect(
      summarizeMatch({ format: "singles_match_play", rounds: [], holes }),
    ).toEqual({ title: "Singles", outcome: "Singles" });
  });
});
