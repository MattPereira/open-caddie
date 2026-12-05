import { describe, expect, it } from "vitest";

import { HOLE_NUMBERS } from "@/modules/courses";
import { scoreRound, scoreSummary } from "../index";

function priorRound(id: number, date: string, scoreDifferential: number) {
  return { id, date: new Date(date), scoreDifferential };
}

/** 18 holes of `strokes` with 2 putts each: 90 strokes, 36 putts for fives. */
function holes(strokes = 5, putts: number | null = 2) {
  return HOLE_NUMBERS.map((hole) => ({ hole, strokes, putts }));
}

const twoPriors = [
  priorRound(1, "2026-02-01", 12),
  priorRound(2, "2026-01-01", 8),
];

describe("scoreRound — totals and completeness", () => {
  it("sums strokes and putts over recorded holes", () => {
    const result = scoreRound({
      scores: [
        { hole: 1, strokes: 5, putts: 2 },
        { hole: 2, strokes: 4, putts: null },
        { hole: 3, strokes: null, putts: null },
      ],
      slope: 113,
      source: { kind: "casual" },
    });

    expect(result).toMatchObject({
      totalStrokes: 9,
      totalPutts: 2,
      recordedStrokesCount: 2,
      recordedPuttsCount: 1,
      isComplete: false,
      hasAllPutts: false,
    });
  });

  it("totals zero with no scores", () => {
    const result = scoreRound({
      scores: [],
      slope: 113,
      source: { kind: "casual" },
    });

    expect(result).toMatchObject({
      totalStrokes: 0,
      totalPutts: 0,
      recordedStrokesCount: 0,
      recordedPuttsCount: 0,
      isComplete: false,
      hasAllPutts: false,
    });
  });

  it("is incomplete with 17 holes scored", () => {
    const result = scoreRound({
      scores: holes().slice(0, 17),
      slope: 113,
      source: { kind: "casual" },
    });

    expect(result.isComplete).toBe(false);
    expect(result.hasAllPutts).toBe(false);
  });

  it("is complete with 18 holes scored and putts on all of them", () => {
    const result = scoreRound({
      scores: holes(),
      slope: 113,
      source: { kind: "casual" },
    });

    expect(result).toMatchObject({
      totalStrokes: 90,
      totalPutts: 36,
      recordedStrokesCount: 18,
      recordedPuttsCount: 18,
      isComplete: true,
      hasAllPutts: true,
    });
  });

  it("is complete without all putts when some putts are missing", () => {
    const scores = holes().map((score) =>
      score.hole === 18 ? { ...score, putts: null } : score,
    );

    const result = scoreRound({
      scores,
      slope: 113,
      source: { kind: "casual" },
    });

    expect(result.isComplete).toBe(true);
    expect(result.recordedPuttsCount).toBe(17);
    expect(result.hasAllPutts).toBe(false);
  });
});

describe("scoreRound — Tournament Round", () => {
  it("computes a Player Index from the best 2 of the last 4 prior differentials", () => {
    const result = scoreRound({
      scores: holes(),
      slope: 113,
      source: {
        kind: "tournament",
        priorRounds: [
          priorRound(1, "2026-04-01", 12),
          priorRound(2, "2026-03-01", 8),
          priorRound(3, "2026-02-01", 20),
          priorRound(4, "2026-01-01", 16),
        ],
      },
    });

    expect(result.playerIndex).toBe(10);
    expect(result.courseHandicap).toBe(10);
    expect(result.playingHandicap).toBe(10);
    expect(result.netStrokes).toBe(80);
    expect(result.usedPriorRoundIds).toEqual([2, 1]);
  });

  it("scales the Player Index by the Tee's slope", () => {
    const result = scoreRound({
      scores: holes(),
      slope: 120,
      source: { kind: "tournament", priorRounds: twoPriors },
    });

    expect(result.playerIndex).toBe(10);
    expect(result.playingHandicap).toBeCloseTo((10 * 120) / 113, 10);
  });

  it("windows to the 4 most recent prior Rounds regardless of input order", () => {
    const result = scoreRound({
      scores: holes(),
      slope: 113,
      // the oldest Round has the best differential but falls outside the window
      source: {
        kind: "tournament",
        priorRounds: [
          priorRound(1, "2026-01-01", 6),
          priorRound(5, "2026-05-01", 10),
          priorRound(3, "2026-03-01", 8),
          priorRound(4, "2026-04-01", 9),
          priorRound(2, "2026-02-01", 7),
        ],
      },
    });

    expect(result.usedPriorRoundIds).toEqual([2, 3]);
    expect(result.playerIndex).toBe(7.5);
  });

  it("windows by date, not by Round id", () => {
    const result = scoreRound({
      scores: holes(),
      slope: 113,
      // ids run opposite to dates: Round 5 is the oldest
      source: {
        kind: "tournament",
        priorRounds: [
          priorRound(1, "2026-05-01", 10),
          priorRound(2, "2026-04-01", 9),
          priorRound(3, "2026-03-01", 8),
          priorRound(4, "2026-02-01", 7),
          priorRound(5, "2026-01-01", 6),
        ],
      },
    });

    expect(result.usedPriorRoundIds).toEqual([4, 3]);
    expect(result.playerIndex).toBe(7.5);
  });

  it("breaks same-date ties by the newer Round id", () => {
    const result = scoreRound({
      scores: holes(),
      slope: 113,
      source: {
        kind: "tournament",
        priorRounds: [
          priorRound(1, "2026-01-01", 1),
          priorRound(2, "2026-01-01", 20),
          priorRound(3, "2026-01-01", 19),
          priorRound(4, "2026-01-01", 18),
          priorRound(5, "2026-01-01", 17),
        ],
      },
    });

    // Round 1 is the oldest by id, so its best differential drops out
    expect(result.usedPriorRoundIds).toEqual([5, 4]);
    expect(result.playerIndex).toBe(17.5);
  });

  it("plays scratch with fewer than 2 prior Rounds", () => {
    const result = scoreRound({
      scores: holes(),
      slope: 113,
      source: {
        kind: "tournament",
        priorRounds: [priorRound(1, "2026-01-01", 15)],
      },
    });

    expect(result.playerIndex).toBeNull();
    expect(result.usedPriorRoundIds).toEqual([]);
    expect(result.courseHandicap).toBe(0);
    expect(result.playingHandicap).toBe(0);
    expect(result.netStrokes).toBe(90);
  });

  it("gives a null net for an incomplete Round", () => {
    const result = scoreRound({
      scores: holes().slice(0, 17),
      slope: 113,
      source: { kind: "tournament", priorRounds: twoPriors },
    });

    expect(result.netStrokes).toBeNull();
    expect(result.playingHandicap).toBe(10);
  });
});

describe("scoreRound — Match Round", () => {
  it("applies the Player Index Override's Course Handicap", () => {
    const result = scoreRound({
      scores: holes(),
      slope: 113,
      source: { kind: "match", playerIndexOverride: 10 },
    });

    expect(result.playerIndex).toBe(10);
    expect(result.courseHandicap).toBe(10);
    expect(result.playingHandicap).toBe(10);
    expect(result.netStrokes).toBe(80);
    expect(result.usedPriorRoundIds).toEqual([]);
  });

  it("plays scratch without an override", () => {
    const result = scoreRound({
      scores: holes(),
      slope: 130,
      source: { kind: "match", playerIndexOverride: null },
    });

    expect(result.playerIndex).toBe(0);
    expect(result.courseHandicap).toBe(0);
    expect(result.playingHandicap).toBe(0);
    expect(result.netStrokes).toBe(90);
  });

  it("previews the override's Course Handicap with no scores", () => {
    const result = scoreRound({
      scores: [],
      slope: 126,
      source: { kind: "match", playerIndexOverride: 11.3 },
    });

    expect(result.playerIndex).toBe(11.3);
    expect(result.courseHandicap).toBeCloseTo((11.3 * 126) / 113, 10);
    expect(result.netStrokes).toBeNull();
  });
});

describe("scoreRound — casual Round", () => {
  it("has no Playing Handicap and no net", () => {
    const result = scoreRound({
      scores: holes(),
      slope: 113,
      source: { kind: "casual" },
    });

    expect(result.playerIndex).toBeNull();
    expect(result.courseHandicap).toBeNull();
    expect(result.playingHandicap).toBeNull();
    expect(result.netStrokes).toBeNull();
    expect(result.usedPriorRoundIds).toEqual([]);
  });
});

describe("scoreRound — already-assessed Playing Handicap", () => {
  it("nets a complete Round against the given Playing Handicap", () => {
    const result = scoreRound({ scores: holes(), playingHandicap: 12.5 });

    expect(result.playingHandicap).toBe(12.5);
    expect(result.netStrokes).toBe(77.5);
    expect(result.totalStrokes).toBe(90);
    expect(result.playerIndex).toBeNull();
    expect(result.courseHandicap).toBeNull();
    expect(result.usedPriorRoundIds).toEqual([]);
  });

  it("gives a null net for an incomplete Round", () => {
    const result = scoreRound({
      scores: holes().slice(0, 17),
      playingHandicap: 12,
    });

    expect(result.netStrokes).toBeNull();
  });

  it("gives a null net without a Playing Handicap", () => {
    const result = scoreRound({ scores: holes(), playingHandicap: null });

    expect(result.netStrokes).toBeNull();
  });
});

describe("scoreSummary", () => {
  it("drops the handicap's workings", () => {
    const score = scoreRound({
      scores: holes(),
      slope: 113,
      source: { kind: "tournament", priorRounds: twoPriors },
    });

    expect(scoreSummary(score)).toEqual({
      totalStrokes: 90,
      totalPutts: 36,
      recordedStrokesCount: 18,
      recordedPuttsCount: 18,
      isComplete: true,
      hasAllPutts: true,
      playingHandicap: 10,
      netStrokes: 80,
    });
  });
});
