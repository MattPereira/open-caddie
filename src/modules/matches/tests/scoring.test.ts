import { describe, expect, it } from "vitest";

import { scoreMatchPlay } from "@/modules/matches";
import { holes, round } from "./scoring-fixtures";

describe("scoreMatchPlay", () => {
  it("decides a Four-Ball hole on each team's lowest net score", () => {
    const result = scoreMatchPlay({
      holes,
      format: "four_ball_match_play",
      rounds: [],
      teams: [
        { id: 10, rounds: [round(1, 0, { 5: 4 }), round(2, 10, { 5: 5 })] },
        { id: 20, rounds: [round(3, 11, { 5: 4 }), round(4, 20, { 5: 6 })] },
      ],
    });
    if (result.status !== "ready") throw new Error("Expected ready Match Play");
    expect(result.contests[0].holes[4]).toMatchObject({
      winningSideId: "20",
      sides: [
        {
          netScore: 4,
          players: [
            { playerId: 1, netScore: 4, receivedStrokes: 0 },
            { playerId: 2, netScore: 4, receivedStrokes: 1 },
          ],
        },
        {
          netScore: 3,
          players: [
            { playerId: 3, netScore: 3, receivedStrokes: 1 },
            { playerId: 4, netScore: 5, receivedStrokes: 1 },
          ],
        },
      ],
    });
  });

  it.each([
    { format: "singles_match_play", count: 1 },
    { format: "singles_match_play", count: 3 },
    { format: "three_ball_match_play", count: 2 },
    { format: "three_ball_match_play", count: 4 },
  ] satisfies {
    format: Parameters<typeof scoreMatchPlay>[0]["format"];
    count: number;
  }[])(
    "reports unavailable for $format with $count eligible Rounds",
    ({ format, count }) => {
      expect(
        scoreMatchPlay({
          holes,
          format,
          rounds: Array.from({ length: count }, (_, i) => round(i, 0)),
        }),
      ).toEqual({ status: "unavailable", reason: "round_count" });
    },
  );

  it("identifies each Side as a Match Team or a Player", () => {
    const fourBall = scoreMatchPlay({
      holes,
      format: "four_ball_match_play",
      rounds: [],
      teams: [
        { id: 10, rounds: [round(1, 0), round(2, 0)] },
        { id: 20, rounds: [round(3, 0), round(4, 0)] },
      ],
    });
    const singles = scoreMatchPlay({
      holes,
      format: "singles_match_play",
      rounds: [round(1, 0), round(2, 0)],
    });
    if (fourBall.status !== "ready" || singles.status !== "ready")
      throw new Error("Expected ready Match Play");
    expect(fourBall.contests[0].sides.map((side) => side.identity)).toEqual([
      { kind: "team", matchTeamId: 10 },
      { kind: "team", matchTeamId: 20 },
    ]);
    expect(singles.contests[0].sides.map((side) => side.identity)).toEqual([
      { kind: "player", playerId: "player-1" },
      { kind: "player", playerId: "player-2" },
    ]);
  });

  it("includes exactly Match Rounds in Match Play", () => {
    for (const kind of ["tournament", "casual"] as const) {
      expect(
        scoreMatchPlay({
          holes,
          format: "singles_match_play",
          rounds: [round(1, 0), { ...round(2, 0), kind }],
        }),
      ).toEqual({ status: "unavailable", reason: "round_count" });
    }
  });

  it("keeps a full roster ready before scores have been entered", () => {
    const result = scoreMatchPlay({
      holes,
      format: "singles_match_play",
      rounds: [round(1, 0), round(2, 0)],
    });
    if (result.status !== "ready") throw new Error("Expected ready Match Play");
    expect(result.contests[0]).toMatchObject({
      state: "unstarted",
      holesCompleted: 0,
      holesRemaining: 18,
    });
    expect(result.contests[0].holes[0]).toMatchObject({
      winningSideId: null,
      status: null,
    });
  });

  it("returns a semantic close-out when the lead exceeds holes remaining", () => {
    const a = Object.fromEntries(
      Array.from({ length: 16 }, (_, i) => [i + 1, 4]),
    );
    const b = { ...a, 1: 5, 2: 5, 3: 5 };
    const result = scoreMatchPlay({
      holes,
      format: "singles_match_play",
      rounds: [round(1, 0, a), round(2, 0, b)],
    });
    if (result.status !== "ready") throw new Error("Expected ready Match Play");
    expect(result.contests[0]).toMatchObject({
      state: "closed",
      holesCompleted: 16,
      holesRemaining: 2,
      finalStatus: { leadingSideId: "player-1", holesUp: 3 },
    });
  });

  it("keeps the close-out margin when holes are scored after the Match is decided", () => {
    const a = Object.fromEntries(
      Array.from({ length: 18 }, (_, i) => [i + 1, 4]),
    );
    const b = { ...a, 1: 5, 2: 5, 3: 5, 17: 5, 18: 5 };
    const result = scoreMatchPlay({
      holes,
      format: "singles_match_play",
      rounds: [round(1, 0, a), round(2, 0, b)],
    });
    if (result.status !== "ready") throw new Error("Expected ready Match Play");
    expect(result.contests[0]).toMatchObject({
      state: "complete",
      finalStatus: { leadingSideId: "player-1", holesUp: 5 },
      closeOut: { leadingSideId: "player-1", holesUp: 3, holesRemaining: 2 },
    });
  });

  it("closes out on the first hole the lead exceeds the holes remaining", () => {
    const a = Object.fromEntries(
      Array.from({ length: 16 }, (_, i) => [i + 1, 4]),
    );
    const b = { ...a, 1: 5, 2: 5, 3: 5 };
    const result = scoreMatchPlay({
      holes,
      format: "singles_match_play",
      rounds: [round(1, 0, a), round(2, 0, b)],
    });
    if (result.status !== "ready") throw new Error("Expected ready Match Play");
    expect(result.contests[0].closeOut).toEqual({
      leadingSideId: "player-1",
      holesUp: 3,
      holesRemaining: 2,
    });
  });

  it("counts only scored holes toward the close-out", () => {
    const a = Object.fromEntries(
      Array.from({ length: 16 }, (_, i) => [i + 2, 4]),
    );
    const b = { ...a, 2: 5, 3: 5, 4: 5 };
    const result = scoreMatchPlay({
      holes,
      format: "singles_match_play",
      rounds: [round(1, 0, a), round(2, 0, b)],
    });
    if (result.status !== "ready") throw new Error("Expected ready Match Play");
    expect(result.contests[0]).toMatchObject({
      state: "closed",
      closeOut: { leadingSideId: "player-1", holesUp: 3, holesRemaining: 2 },
    });
  });

  it.each([
    { name: "level after 15 holes", leaderHoles: [] as number[], played: 15 },
    { name: "dormie", leaderHoles: [1, 2], played: 16 },
    { name: "won on the last hole", leaderHoles: [18], played: 18 },
  ])("has no close-out when the Match is $name", ({ leaderHoles, played }) => {
    const a = Object.fromEntries(
      Array.from({ length: played }, (_, i) => [i + 1, 4]),
    );
    const b = {
      ...a,
      ...Object.fromEntries(leaderHoles.map((hole) => [hole, 5])),
    };
    const result = scoreMatchPlay({
      holes,
      format: "singles_match_play",
      rounds: [round(1, 0, a), round(2, 0, b)],
    });
    if (result.status !== "ready") throw new Error("Expected ready Match Play");
    expect(result.contests[0].closeOut).toBeNull();
  });

  it("returns a tied final result when every hole is halved", () => {
    const scores = Object.fromEntries(
      Array.from({ length: 18 }, (_, i) => [i + 1, 4]),
    );
    const result = scoreMatchPlay({
      holes,
      format: "singles_match_play",
      rounds: [round(1, 0, scores), round(2, 0, scores)],
    });
    if (result.status !== "ready") throw new Error("Expected ready Match Play");
    expect(result.contests[0]).toMatchObject({
      state: "complete",
      holesCompleted: 18,
      holesRemaining: 0,
      finalStatus: { leadingSideId: null, holesUp: 0 },
    });
  });

  it("uses scratch for an absent Playing Handicap and no strokes for a null Stroke Index", () => {
    const result = scoreMatchPlay({
      format: "singles_match_play",
      rounds: [round(1, null, { 1: 4, 2: 4 }), round(2, 1, { 1: 4, 2: 4 })],
      holes: [
        { hole: 1, strokeIndex: null },
        { hole: 2, strokeIndex: 1 },
      ],
    });
    if (result.status !== "ready") throw new Error("Expected ready Match Play");
    expect(result.contests[0].holes.slice(0, 2)).toMatchObject([
      {
        winningSideId: null,
        playerScores: [
          { netScore: 4, receivedStrokes: 0 },
          { netScore: 4, receivedStrokes: 0 },
        ],
      },
      {
        winningSideId: "player-2",
        playerScores: [
          { netScore: 4, receivedStrokes: 0 },
          { netScore: 3, receivedStrokes: 1 },
        ],
      },
    ]);
  });

  it("reports unavailable unless Four-Ball has exactly two full Match Teams of Match Rounds", () => {
    const pair = (id: number) => ({
      id,
      rounds: [round(id * 10 + 1, 0), round(id * 10 + 2, 0)],
    });
    const cases = [
      undefined,
      [pair(1)],
      [pair(1), pair(2), pair(3)],
      [{ id: 1, rounds: [round(11, 0)] }, pair(2)],
      [
        pair(1),
        {
          id: 2,
          rounds: [
            round(21, 0),
            { ...round(22, 0), kind: "tournament" as const },
          ],
        },
      ],
    ];
    for (const teams of cases) {
      expect(
        scoreMatchPlay({
          holes,
          format: "four_ball_match_play",
          rounds: [],
          teams,
        }),
      ).toEqual({ status: "unavailable", reason: "teams" });
    }
  });

  it("counts a Four-Ball team's better ball and credits the partner who made it", () => {
    const result = scoreMatchPlay({
      holes,
      format: "four_ball_match_play",
      rounds: [],
      teams: [
        {
          id: 10,
          rounds: [round(1, 0, { 1: 5 }), round(2, 0, { 1: 4, 2: 4 })],
        },
        {
          id: 20,
          rounds: [round(3, 0, { 1: 5, 2: 5 }), round(4, 0, { 1: 5, 2: 5 })],
        },
      ],
    });
    if (result.status !== "ready") throw new Error("Expected ready Match Play");
    const contest = result.contests[0];
    expect(contest.sides.map((side) => side.roundIds)).toEqual([
      [1, 2],
      [3, 4],
    ]);
    for (const hole of contest.holes.slice(0, 2)) {
      expect(hole).toMatchObject({
        winningSideId: "10",
        sides: [
          { grossScore: 4, netScore: 4 },
          { grossScore: 5, netScore: 5 },
        ],
      });
    }
    expect(contest.holes[0].playerScores).toEqual([
      {
        roundId: 1,
        sideId: "10",
        netScore: 5,
        receivedStrokes: 0,
        wonHole: false,
      },
      {
        roundId: 2,
        sideId: "10",
        netScore: 4,
        receivedStrokes: 0,
        wonHole: true,
      },
      {
        roundId: 3,
        sideId: "20",
        netScore: 5,
        receivedStrokes: 0,
        wonHole: false,
      },
      {
        roundId: 4,
        sideId: "20",
        netScore: 5,
        receivedStrokes: 0,
        wonHole: false,
      },
    ]);
    expect(contest.holes[1].playerScores.slice(0, 2)).toMatchObject([
      { roundId: 1, netScore: null, wonHole: false },
      { roundId: 2, netScore: 4, wonHole: true },
    ]);
  });

  it("on a tied better ball, reports the credited partner's gross and strokes", () => {
    const result = scoreMatchPlay({
      holes,
      format: "four_ball_match_play",
      rounds: [],
      teams: [
        { id: 10, rounds: [round(1, 0, { 1: 4 }), round(2, 2, { 1: 5 })] },
        { id: 20, rounds: [round(3, 0, { 1: 6 }), round(4, 0, { 1: 6 })] },
      ],
    });
    if (result.status !== "ready") throw new Error("Expected ready Match Play");
    const hole = result.contests[0].holes[0];

    expect(hole.playerScores.filter((p) => p.wonHole)).toEqual([
      expect.objectContaining({ roundId: 1, netScore: 4, receivedStrokes: 0 }),
    ]);
    expect(hole.sides[0]).toMatchObject({
      grossScore: 4,
      netScore: 4,
      receivedStrokes: 0,
    });
  });

  it("counts only holes both sides have scored as completed", () => {
    const result = scoreMatchPlay({
      holes,
      format: "singles_match_play",
      rounds: [round(1, 0, { 1: 4, 2: 4, 3: 4 }), round(2, 0, { 1: 4 })],
    });
    if (result.status !== "ready") throw new Error("Expected ready Match Play");
    expect(result.contests[0]).toMatchObject({
      holesCompleted: 1,
      holesRemaining: 17,
      state: "in_progress",
    });
  });

  it("treats a hole with no recorded score row as unplayed", () => {
    const sparse = {
      ...round(1, 0, { 1: 4 }),
      scores: [{ hole: 1, strokes: 4 }],
    };
    const result = scoreMatchPlay({
      holes,
      format: "singles_match_play",
      rounds: [sparse, round(2, 0, { 1: 5, 2: 5 })],
    });
    if (result.status !== "ready") throw new Error("Expected ready Match Play");
    expect(result.contests[0].holes.slice(0, 2)).toMatchObject([
      { winningSideId: "player-1" },
      {
        winningSideId: null,
        playerScores: [{ netScore: null }, { netScore: 5 }],
      },
    ]);
  });

  it("keeps a dormie match in progress when the lead equals holes remaining", () => {
    const a = Object.fromEntries(
      Array.from({ length: 16 }, (_, i) => [i + 1, 4]),
    );
    const result = scoreMatchPlay({
      holes,
      format: "singles_match_play",
      rounds: [round(1, 0, a), round(2, 0, { ...a, 1: 5, 2: 5 })],
    });
    if (result.status !== "ready") throw new Error("Expected ready Match Play");
    expect(result.contests[0]).toMatchObject({
      state: "in_progress",
      holesRemaining: 2,
      finalStatus: { leadingSideId: "player-1", holesUp: 2 },
    });
  });

  it("nets holes won against holes lost in the running and final status", () => {
    const result = scoreMatchPlay({
      holes,
      format: "singles_match_play",
      rounds: [
        round(1, 0, { 1: 4, 2: 4, 3: 4, 4: 5 }),
        round(2, 0, { 1: 5, 2: 5, 3: 5, 4: 4, 5: 4 }),
      ],
    });
    if (result.status !== "ready") throw new Error("Expected ready Match Play");
    const contest = result.contests[0];
    expect(contest.holes.slice(0, 5).map((hole) => hole.status)).toEqual([
      { leadingSideId: "player-1", holesUp: 1 },
      { leadingSideId: "player-1", holesUp: 2 },
      { leadingSideId: "player-1", holesUp: 3 },
      { leadingSideId: "player-1", holesUp: 2 },
      null,
    ]);
    expect(contest.finalStatus).toEqual({
      leadingSideId: "player-1",
      holesUp: 2,
    });
    expect(contest.sides.map((side) => side.holesWon)).toEqual([3, 1]);
  });

  it("does not decide a hole until both sides score, even on a net score of zero or below", () => {
    const result = scoreMatchPlay({
      holes,
      format: "singles_match_play",
      rounds: [round(1, 0), round(2, 36, { 1: 1, 2: 2 })],
    });
    if (result.status !== "ready") throw new Error("Expected ready Match Play");
    expect(result.contests[0].holes.slice(0, 2)).toMatchObject([
      { winningSideId: null, playerScores: [{}, { netScore: -1 }] },
      { winningSideId: null, playerScores: [{}, { netScore: 0 }] },
    ]);
  });

  it("scores Singles using relative Playing Handicaps", () => {
    const result = scoreMatchPlay({
      holes,
      format: "singles_match_play",
      rounds: [round(1, 4, { 1: 4 }), round(2, 5, { 1: 4 })],
    });
    expect(result.status).toBe("ready");
    if (result.status !== "ready") throw new Error("Expected ready Match Play");
    expect(result.contests[0].holes[0]).toMatchObject({
      winningSideId: "player-2",
      playerScores: [
        { roundId: 1, netScore: 4, receivedStrokes: 0, wonHole: false },
        { roundId: 2, netScore: 3, receivedStrokes: 1, wonHole: true },
      ],
    });
    expect(result.contests[0]).toMatchObject({
      holesCompleted: 1,
      holesRemaining: 17,
      state: "in_progress",
      finalStatus: { leadingSideId: "player-2", holesUp: 1 },
      sides: [{ holesWon: 0 }, { holesWon: 1 }],
    });
  });
});
