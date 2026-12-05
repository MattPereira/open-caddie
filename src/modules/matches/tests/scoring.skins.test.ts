import { describe, expect, it } from "vitest";

import { scoreMatchSkins } from "@/modules/matches";
import { holes, round } from "./scoring-fixtures";

describe("scoreMatchSkins", () => {
  it("includes the full Match roster and excludes Tournament and casual Rounds", () => {
    const result = scoreMatchSkins(
      [
        round(1, 0, { 1: 4 }),
        round(2, 0, { 1: 5 }),
        round(3, 0),
        { ...round(4, 0, { 1: 3 }), kind: "tournament" },
        { ...round(5, 0, { 1: 3 }), kind: "casual" },
      ],
      holes,
    );
    if (result.status !== "ready") throw new Error("Expected ready Skins");
    expect(result.players.map((player) => player.id)).toEqual([1, 2, 3]);
    expect(result.holes[0]).toMatchObject({
      winningRoundId: null,
      skinsAwarded: 0,
    });
  });

  it("keeps handicaps stable when an unstarted player records their first score", () => {
    const started = [round(1, 4, { 5: 4, 6: 4 }), round(2, 5, { 5: 5, 6: 5 })];
    const before = scoreMatchSkins([...started, round(3, 0)], holes);
    const after = scoreMatchSkins([...started, round(3, 0, { 6: 6 })], holes);
    if (before.status !== "ready" || after.status !== "ready") {
      throw new Error("Expected ready Skins");
    }
    expect(before.holes[4]).toMatchObject({
      winningRoundId: null,
      skinsAwarded: 0,
      players: [
        { roundId: 1, netScore: 4, receivedStrokes: 0 },
        { roundId: 2, netScore: 4, receivedStrokes: 1 },
        { roundId: 3, netScore: null, receivedStrokes: 0 },
      ],
    });
    expect(after.holes[4]).toEqual(before.holes[4]);

    const completed = scoreMatchSkins(
      [...started, round(3, 0, { 5: 5, 6: 6 })],
      holes,
    );
    if (completed.status !== "ready") throw new Error("Expected ready Skins");
    expect(completed.holes[4]).toMatchObject({
      winningRoundId: null,
      skinsAwarded: 0,
    });
    expect(after.holes[5]).toMatchObject({
      winningRoundId: 1,
      skinsAwarded: 1,
    });
    expect(completed.holes[5]).toMatchObject({
      winningRoundId: 1,
      skinsAwarded: 2,
    });
  });
  it("reports unavailable until at least two players can be scored", () => {
    expect(scoreMatchSkins([], holes)).toEqual({
      status: "unavailable",
      reason: "players_with_scores",
    });
    expect(scoreMatchSkins([round(1, 0, { 1: 4 })], holes)).toEqual({
      status: "unavailable",
      reason: "players_with_scores",
    });
  });

  it("reports unavailable while fewer than two players have recorded a score", () => {
    expect(
      scoreMatchSkins([round(1, 0, { 1: 4 }), round(2, 0)], holes),
    ).toEqual({
      status: "unavailable",
      reason: "players_with_scores",
    });
  });

  it("totals each player's received strokes and reports each hole's Stroke Index", () => {
    const fullRound = Object.fromEntries(holes.map(({ hole }) => [hole, 5]));
    const result = scoreMatchSkins(
      [round(1, 0, fullRound), round(2, 20, fullRound)],
      holes,
    );
    if (result.status !== "ready") throw new Error("Expected ready Skins");
    expect(result.players.map((player) => player.receivedStrokes)).toEqual([
      0, 20,
    ]);
    expect(result.holes.map((hole) => hole.strokeIndex)).toEqual(
      holes.map((hole) => hole.strokeIndex),
    );
  });

  it("awards no Skins on an incomplete hole", () => {
    const result = scoreMatchSkins(
      [round(1, 0, { 1: 4, 2: 4 }), round(2, 0, { 2: 5 })],
      holes,
    );
    if (result.status !== "ready") throw new Error("Expected ready Skins");
    expect(result.holes.slice(0, 2)).toMatchObject([
      { winningRoundId: null, skinsAwarded: 0 },
      { winningRoundId: 1, skinsAwarded: 1 },
    ]);
  });

  it("uses 100% individual relative handicaps independently of Match Play Sides", () => {
    const result = scoreMatchSkins(
      [
        round(1, 0, { 10: 4 }),
        round(2, 10, { 10: 4 }),
        round(3, 20, { 10: 5 }),
      ],
      holes,
    );
    if (result.status !== "ready") throw new Error("Expected ready Skins");
    expect(result.holes[9]).toMatchObject({
      winningRoundId: 2,
      skinsAwarded: 1,
    });
    expect(result.holes[9].players).toMatchObject([
      { roundId: 1, receivedStrokes: 0 },
      { roundId: 2, receivedStrokes: 1 },
      { roundId: 3, receivedStrokes: 1 },
    ]);
  });

  it("carries tied completed holes into the next unique low score", () => {
    const result = scoreMatchSkins(
      [round(1, 0, { 1: 4, 2: 4 }), round(2, 0, { 1: 4, 2: 5 })],
      holes,
    );
    if (result.status !== "ready") throw new Error("Expected ready Skins");
    expect(result.holes.slice(0, 2)).toMatchObject([
      { winningRoundId: null, skinsAwarded: 0 },
      { winningRoundId: 1, skinsAwarded: 2 },
    ]);
    expect(result.players).toMatchObject([
      { id: 1, skinsWon: 2 },
      { id: 2, skinsWon: 0 },
    ]);
  });
});
