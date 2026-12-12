import { describe, expect, it } from "vitest";

import {
  scoreMatchPlay,
  scoreMatchSkins,
  type ScoredContest,
  type ScoringRound,
} from "@/modules/matches";

// Out of hole order, so a stroke on the wrong hole can't pass as the right Stroke Index.
const strokeIndexByHole = [
  7, 3, 15, 1, 11, 17, 5, 13, 9, 8, 16, 2, 12, 18, 4, 10, 6, 14,
];
const courseHoles = strokeIndexByHole.map((strokeIndex, index) => ({
  hole: index + 1,
  strokeIndex,
}));

// Strokes are only reported on scored holes, so every hole gets a score.
function fullRound(id: number, playingHandicap: number): ScoringRound {
  return {
    id,
    playerId: `player-${id}`,
    kind: "match",
    playingHandicap,
    recordedStrokesCount: 18,
    scores: courseHoles.map(({ hole }) => ({ hole, strokes: 4 })),
  };
}

function readyMatchPlay(input: Parameters<typeof scoreMatchPlay>[0]) {
  const result = scoreMatchPlay(input);
  if (result.status !== "ready") throw new Error("Expected ready Match Play");
  return result;
}

function strokesByStrokeIndex(contest: ScoredContest, roundId: number) {
  const byStrokeIndex = Array<number>(18).fill(0);
  contest.holes.forEach((hole, index) => {
    const score = hole.playerScores.find((s) => s.roundId === roundId);
    byStrokeIndex[strokeIndexByHole[index] - 1] = score?.receivedStrokes ?? 0;
  });
  return byStrokeIndex;
}

describe("Match Allowance scenarios", () => {
  it("S1: Singles 12.4 vs 5.1 gives 7 strokes on Stroke Index 1–7, and none to the lower Player", () => {
    const [contest] = readyMatchPlay({
      holes: courseHoles,
      format: "singles_match_play",
      rounds: [fullRound(1, 12.4), fullRound(2, 5.1)],
    }).contests;

    expect(contest.sides.map((side) => side.receivedStrokes)).toEqual([7, 0]);
    expect(strokesByStrokeIndex(contest, 1)).toEqual([
      ...Array(7).fill(1),
      ...Array(11).fill(0),
    ]);
    expect(strokesByStrokeIndex(contest, 2)).toEqual(Array(18).fill(0));
  });

  it("S4: Singles 26.0 vs 2.0 gives 24 strokes, two on Stroke Index 1–6 and one on every other hole", () => {
    const [contest] = readyMatchPlay({
      holes: courseHoles,
      format: "singles_match_play",
      rounds: [fullRound(1, 26.0), fullRound(2, 2.0)],
    }).contests;

    expect(contest.sides[0].receivedStrokes).toBe(24);
    expect(strokesByStrokeIndex(contest, 1)).toEqual([
      ...Array(6).fill(2),
      ...Array(12).fill(1),
    ]);
    // Hole 4 is Stroke Index 1: two strokes take the 4 to a net 2.
    expect(contest.holes[3].playerScores[0]).toMatchObject({
      receivedStrokes: 2,
      netScore: 2,
    });
  });

  it("S8: a Match Allowance gap of 6.5 rounds up to 7", () => {
    const [contest] = readyMatchPlay({
      holes: courseHoles,
      format: "singles_match_play",
      rounds: [fullRound(1, 7.5), fullRound(2, 1.0)],
    }).contests;

    expect(contest.sides[0].receivedStrokes).toBe(7);
  });

  it("S2: Four-Ball Match Play 20.3 / 14.0 / 8.6 / 2.2 gives 90% of the gap: 16 / 11 / 6 / 0", () => {
    const [contest] = readyMatchPlay({
      holes: courseHoles,
      format: "four_ball_match_play",
      rounds: [],
      teams: [
        { id: 10, rounds: [fullRound(1, 20.3), fullRound(4, 2.2)] },
        { id: 20, rounds: [fullRound(2, 14.0), fullRound(3, 8.6)] },
      ],
    }).contests;

    expect(
      [1, 2, 3, 4].map((roundId) =>
        strokesByStrokeIndex(contest, roundId).reduce((sum, n) => sum + n, 0),
      ),
    ).toEqual([16, 11, 6, 0]);
  });

  it("S3: Match Skins in that Four-Ball Match gives the full gap: 18 / 12 / 6 / 0", () => {
    const result = scoreMatchSkins(
      [
        fullRound(1, 20.3),
        fullRound(2, 14.0),
        fullRound(3, 8.6),
        fullRound(4, 2.2),
      ],
      courseHoles,
    );
    if (result.status !== "ready") throw new Error("Expected ready Skins");

    expect(result.players.map((player) => player.receivedStrokes)).toEqual([
      18, 12, 6, 0,
    ]);
    expect(result.holes.map((hole) => hole.strokeIndex)).toEqual(
      strokeIndexByHole,
    );
  });

  it("S9: Three-Ball 3 / 10 / 18 measures each Contest from its lower Player: 7, 15, 8", () => {
    const result = readyMatchPlay({
      holes: courseHoles,
      format: "three_ball_match_play",
      rounds: [fullRound(1, 3), fullRound(2, 10), fullRound(3, 18)],
    });

    expect(
      result.contests.map((contest) => contest.sides.map((side) => side.id)),
    ).toEqual([
      ["player-1", "player-2"],
      ["player-1", "player-3"],
      ["player-2", "player-3"],
    ]);
    expect(
      result.contests.map((contest) =>
        contest.sides.map((side) => side.receivedStrokes),
      ),
    ).toEqual([
      [0, 7],
      [0, 15],
      [0, 8],
    ]);
    // Every hole is a gross 4, so each received stroke wins its hole.
    expect(
      result.contests.map((contest) =>
        contest.sides.map((side) => side.holesWon),
      ),
    ).toEqual([
      [0, 7],
      [0, 15],
      [0, 8],
    ]);
  });
});
