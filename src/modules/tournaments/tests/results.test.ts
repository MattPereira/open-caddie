import { describe, expect, it } from "vitest";

import { comparePlayers } from "@/modules/players";

import {
  tournamentSkins,
  tournamentSkinsTable,
  greenieWinners,
  tournamentRankingByPutts,
  tournamentRankingByStrokes,
} from "@/modules/tournaments";

type Player = {
  playerId: string;
  firstName: string | null;
  lastName: string | null;
  username: string | null;
};

function player(playerId: string, lastName: string | null = playerId): Player {
  return { playerId, firstName: null, lastName, username: null };
}

function round(
  playerId: string,
  overrides: Partial<{
    lastName: string | null;
    isComplete: boolean;
    netStrokes: number | null;
    totalStrokes: number;
    totalPutts: number;
    hasAllPutts: boolean;
  }> = {},
) {
  return {
    ...player(playerId, overrides.lastName ?? playerId),
    isComplete: true,
    netStrokes: 72,
    totalStrokes: 80,
    totalPutts: 32,
    hasAllPutts: true,
    ...overrides,
  };
}

const ids = (rounds: { playerId: string }[]) => rounds.map((r) => r.playerId);

describe("comparePlayers (Tournament ranking tiebreak)", () => {
  it("orders by last name, first name, username, then Player id", () => {
    const players = [
      { playerId: "4", lastName: "B", firstName: "A", username: "a" },
      { playerId: "3", lastName: "A", firstName: "B", username: "a" },
      { playerId: "2", lastName: "A", firstName: "A", username: "b" },
      { playerId: "1", lastName: "A", firstName: "A", username: "b" },
      { playerId: "0", lastName: "A", firstName: "A", username: "a" },
    ];

    expect(ids([...players].sort(comparePlayers))).toEqual([
      "0",
      "1",
      "2",
      "3",
      "4",
    ]);
  });
});

describe("tournamentRankingByStrokes", () => {
  it("ranks complete Rounds by net, then gross, then player", () => {
    const ranked = tournamentRankingByStrokes([
      round("d", { netStrokes: 70 }),
      round("c", { netStrokes: 68, totalStrokes: 82 }),
      round("b", { netStrokes: 68, totalStrokes: 80 }),
      round("a", { netStrokes: 70 }),
    ]);

    expect(ids(ranked)).toEqual(["b", "c", "a", "d"]);
  });

  it("excludes incomplete Rounds and Rounds without a net score", () => {
    const ranked = tournamentRankingByStrokes([
      round("a", { isComplete: false, netStrokes: 60 }),
      round("b", { netStrokes: null }),
      round("c"),
    ]);

    expect(ids(ranked)).toEqual(["c"]);
  });
});

describe("tournamentRankingByPutts", () => {
  it("ranks by putts, then net, then gross, then player", () => {
    const ranked = tournamentRankingByPutts([
      round("e", { totalPutts: 30, netStrokes: 70, totalStrokes: 80 }),
      round("d", { totalPutts: 30, netStrokes: 70, totalStrokes: 80 }),
      round("c", { totalPutts: 30, netStrokes: 70, totalStrokes: 78 }),
      round("b", { totalPutts: 30, netStrokes: 69, totalStrokes: 90 }),
      round("a", { totalPutts: 31, netStrokes: 60 }),
    ]);

    expect(ids(ranked)).toEqual(["b", "c", "d", "e", "a"]);
  });

  it("ranks a Round without a net score after one with a net score", () => {
    const ranked = tournamentRankingByPutts([
      round("a", { totalPutts: 30, netStrokes: null }),
      round("b", { totalPutts: 30, netStrokes: 80 }),
    ]);

    expect(ids(ranked)).toEqual(["b", "a"]);
  });

  it("requires a complete Round with putts on all 18 holes", () => {
    const ranked = tournamentRankingByPutts([
      round("a", { hasAllPutts: false, totalPutts: 20 }),
      round("b", { isComplete: false, totalPutts: 20 }),
      round("c"),
    ]);

    expect(ids(ranked)).toEqual(["c"]);
  });
});

describe("greenieWinners", () => {
  it("picks the closest Greenie on each hole, ordered by hole", () => {
    const winners = greenieWinners([
      { ...player("a"), hole: 7, feet: 3, inches: 0 },
      { ...player("b"), hole: 3, feet: 10, inches: 2 },
      { ...player("c"), hole: 3, feet: 10, inches: 1 },
      { ...player("d"), hole: 7, feet: 2, inches: 11 },
    ]);

    expect(winners.map((g) => [g.hole, g.playerId])).toEqual([
      [3, "c"],
      [7, "d"],
    ]);
  });

  it("breaks equal distances with the player tiebreak", () => {
    const winners = greenieWinners([
      { ...player("z", "Same"), hole: 3, feet: 5, inches: 0 },
      { ...player("y", "Same"), hole: 3, feet: 5, inches: 0 },
    ]);

    expect(winners.map((g) => g.playerId)).toEqual(["y"]);
  });

  it.each([
    { near: [0, 10], far: [0, 11] },
    { near: [1, 6], far: [2, 0] },
  ])(
    "picks $near.0'$near.1\" over $far.0'$far.1\" whichever is entered first",
    ({ near, far }) => {
      const a = { ...player("near"), hole: 3, feet: near[0], inches: near[1] };
      const b = { ...player("far"), hole: 3, feet: far[0], inches: far[1] };

      expect(greenieWinners([a, b]).map((g) => g.playerId)).toEqual(["near"]);
      expect(greenieWinners([b, a]).map((g) => g.playerId)).toEqual(["near"]);
    },
  );
});

function skinsRound(
  playerId: string,
  playingHandicap: number,
  strokesByHole: Partial<Record<number, number | null>>,
  isComplete = true,
) {
  return {
    ...player(playerId),
    isComplete,
    playingHandicap,
    scores: Array.from({ length: 18 }, (_, index) => ({
      hole: index + 1,
      strokeIndex: index + 1,
      strokes:
        index + 1 in strokesByHole ? (strokesByHole[index + 1] ?? null) : 4,
    })),
  };
}

describe("tournamentSkins", () => {
  it("awards a hole to a unique low net score", () => {
    const skins = tournamentSkins([
      skinsRound("a", 0, { 18: 3 }),
      skinsRound("b", 0, {}),
    ]);

    expect(skins).toEqual([
      expect.objectContaining({ hole: 18, strokes: 3, netStrokes: 3 }),
    ]);
    expect(skins[0].round.playerId).toBe("a");
  });

  it("does not carry tied holes forward", () => {
    const skins = tournamentSkins([
      skinsRound("a", 0, { 1: 3, 2: 3 }),
      skinsRound("b", 0, { 1: 3 }),
    ]);

    expect(skins.map((skin) => [skin.hole, skin.round.playerId])).toEqual([
      [2, "a"],
    ]);
  });

  it("voids a hole when any complete Round has no score on it", () => {
    const skins = tournamentSkins([
      skinsRound("a", 0, { 1: 2 }),
      skinsRound("b", 0, { 1: null }),
    ]);

    expect(skins).toEqual([]);
  });

  it("voids a hole for a missing score even where that Round gets a stroke", () => {
    const skins = tournamentSkins([
      skinsRound("a", 0, { 1: 3 }),
      skinsRound("b", 2, { 1: null }),
    ]);

    expect(skins).toEqual([]);
  });

  it("voids a hole when a complete Round has no score row for it", () => {
    const missingHoleOne = skinsRound("b", 0, {});
    const skins = tournamentSkins([
      skinsRound("a", 0, { 1: 3 }),
      { ...missingHoleOne, scores: missingHoleOne.scores.slice(1) },
    ]);

    expect(skins).toEqual([]);
  });

  it("voids a hole with no Stroke Index", () => {
    const noStrokeIndex = skinsRound("a", 2, { 1: 3 });
    const skins = tournamentSkins([
      {
        ...noStrokeIndex,
        scores: noStrokeIndex.scores.map((score) =>
          score.hole === 1 ? { ...score, strokeIndex: null } : score,
        ),
      },
      skinsRound("b", 0, {}),
    ]);

    expect(skins).toEqual([]);
  });

  it("ignores incomplete Rounds", () => {
    const skins = tournamentSkins([
      skinsRound("a", 0, { 1: 3 }),
      skinsRound("b", 0, {}),
      skinsRound("c", 0, { 1: 2, 2: null }, false),
    ]);

    expect(skins.map((skin) => [skin.hole, skin.round.playerId])).toEqual([
      [1, "a"],
    ]);
  });

  it("gives one stroke on holes up to half the Playing Handicap, rounded down", () => {
    const skins = tournamentSkins([
      skinsRound("a", 5, { 2: 4, 3: 4 }),
      skinsRound("b", 0, { 2: 5, 3: 3 }),
    ]);

    // PH 5 → strokes on hole handicaps 1–2, so a's 4 on hole 2 nets 3.
    expect(
      skins.map((skin) => [skin.hole, skin.round.playerId, skin.netStrokes]),
    ).toEqual([
      [1, "a", 3],
      [2, "a", 3],
      [3, "b", 3],
    ]);
  });

  it("caps strokes at one per hole", () => {
    const skins = tournamentSkins([
      skinsRound("a", 54, {}),
      skinsRound("b", 0, { 18: 2 }),
    ]);

    expect(skins).toHaveLength(18);
    expect(skins.at(-1)).toEqual(
      expect.objectContaining({ hole: 18, netStrokes: 2 }),
    );
  });
});

describe("tournamentSkinsTable", () => {
  function cell(
    table: ReturnType<typeof tournamentSkinsTable>,
    playerId: string,
    hole: number,
  ) {
    return table.rows
      .find((row) => row.round.playerId === playerId)
      ?.cells.find((c) => c.hole === hole);
  }

  it("marks each hole won, tied or skipped", () => {
    const table = tournamentSkinsTable([
      skinsRound("a", 0, { 1: 3, 3: null }),
      skinsRound("b", 0, {}),
    ]);

    expect(table.holes.slice(0, 3)).toEqual([
      { hole: 1, result: "won" },
      { hole: 2, result: "tied" },
      { hole: 3, result: "skipped" },
    ]);
  });

  it("rings only the winning cell, and counts it", () => {
    const table = tournamentSkinsTable([
      skinsRound("a", 0, { 1: 3 }),
      skinsRound("b", 0, {}),
    ]);

    expect(cell(table, "a", 1)?.wonSkin).toBe(true);
    expect(cell(table, "b", 1)?.wonSkin).toBe(false);
    expect(cell(table, "a", 2)?.wonSkin).toBe(false);
    expect(table.rows.map((row) => [row.round.playerId, row.skinsWon])).toEqual(
      [
        ["a", 1],
        ["b", 0],
      ],
    );
  });

  it("agrees with tournamentSkins on every hole", () => {
    const rounds = [
      skinsRound("a", 5, { 1: 5, 2: 4, 3: 4, 7: null }),
      skinsRound("b", 0, { 2: 5, 3: 3, 4: 3 }),
      skinsRound("c", 12, { 4: 4, 5: 3 }),
      skinsRound("d", 0, { 1: 2 }, false),
    ];
    const won = tournamentSkinsTable(rounds).rows.flatMap((row) =>
      row.cells
        .filter((c) => c.wonSkin)
        .map((c) => [c.hole, row.round.playerId]),
    );

    expect(won.sort((x, y) => Number(x[0]) - Number(y[0]))).toEqual(
      tournamentSkins(rounds).map((skin) => [skin.hole, skin.round.playerId]),
    );
  });

  it("shows net scores and where a Skins Stroke applied", () => {
    const table = tournamentSkinsTable([
      skinsRound("a", 5, { 2: 5, 3: 5 }),
      skinsRound("b", 0, {}),
    ]);

    expect(cell(table, "a", 2)).toEqual({
      hole: 2,
      netStrokes: 4,
      receivedStroke: true,
      wonSkin: false,
    });
    expect(cell(table, "a", 3)).toMatchObject({
      netStrokes: 5,
      receivedStroke: false,
    });
  });

  it("shows no score where a hole has no strokes or no Stroke Index", () => {
    const noStrokeIndex = skinsRound("a", 2, {});
    const table = tournamentSkinsTable([
      {
        ...noStrokeIndex,
        scores: noStrokeIndex.scores.map((score) =>
          score.hole === 1 ? { ...score, strokeIndex: null } : score,
        ),
      },
      skinsRound("b", 0, { 2: null }),
    ]);

    expect(cell(table, "a", 1)).toMatchObject({
      netStrokes: null,
      receivedStroke: false,
    });
    expect(cell(table, "b", 2)?.netStrokes).toBeNull();
  });

  it("shows incomplete Rounds' scores but never awards them a skin", () => {
    const table = tournamentSkinsTable([
      skinsRound("a", 0, { 1: 3 }),
      skinsRound("b", 0, {}),
      skinsRound("c", 2, { 1: 2 }, false),
    ]);

    expect(cell(table, "c", 1)).toEqual({
      hole: 1,
      netStrokes: 1,
      receivedStroke: true,
      wonSkin: false,
    });
    expect(cell(table, "a", 1)?.wonSkin).toBe(true);
  });

  it("sorts by skins won, then name, with incomplete Rounds last", () => {
    const table = tournamentSkinsTable([
      skinsRound("z-incomplete", 0, { 1: 1, 2: 1 }, false),
      skinsRound("d", 0, {}),
      skinsRound("c", 0, { 1: 3 }),
      skinsRound("b", 0, {}),
      skinsRound("a-incomplete", 0, {}, false),
      skinsRound("e", 0, { 2: 3, 3: 3 }),
    ]);

    expect(table.rows.map((row) => row.round.playerId)).toEqual([
      "e",
      "c",
      "b",
      "d",
      "a-incomplete",
      "z-incomplete",
    ]);
  });

  it("skips every hole when there are no complete Rounds", () => {
    const table = tournamentSkinsTable([skinsRound("a", 0, {}, false)]);

    expect(table.holes.every((hole) => hole.result === "skipped")).toBe(true);
    expect(table.rows[0].skinsWon).toBe(0);
  });
});

describe("Skins Strokes scenarios", () => {
  // Out of hole order, so a stroke on the wrong hole can't pass as the right Stroke Index.
  const strokeIndexByHole = [
    7, 3, 15, 1, 11, 17, 5, 13, 9, 8, 16, 2, 12, 18, 4, 10, 6, 14,
  ];

  function evenRound(playerId: string, playingHandicap: number) {
    return {
      ...player(playerId),
      isComplete: true,
      playingHandicap,
      scores: strokeIndexByHole.map((strokeIndex, index) => ({
        hole: index + 1,
        strokeIndex,
        strokes: 4,
      })),
    };
  }

  // Level on gross with a scratch Player, a Player wins exactly the holes
  // where they get a Skins Stroke.
  function strokedStrokeIndexes(playingHandicap: number) {
    return tournamentSkins([
      evenRound("player", playingHandicap),
      evenRound("scratch", 0),
    ])
      .map((skin) => strokeIndexByHole[skin.hole - 1])
      .sort((a, b) => a - b);
  }

  it.each([
    {
      scenario: "S5",
      playingHandicap: 12.4,
      strokeIndexes: [1, 2, 3, 4, 5, 6],
    },
    { scenario: "S5", playingHandicap: 5.1, strokeIndexes: [1, 2] },
    {
      scenario: "S6",
      playingHandicap: 40.0,
      strokeIndexes: Array.from({ length: 18 }, (_, i) => i + 1),
    },
    { scenario: "S7", playingHandicap: 1.9, strokeIndexes: [] },
    {
      scenario: "S8",
      playingHandicap: 13.9,
      strokeIndexes: [1, 2, 3, 4, 5, 6],
    },
  ])(
    "$scenario: a Playing Handicap of $playingHandicap gets Skins Strokes on Stroke Index $strokeIndexes",
    ({ playingHandicap, strokeIndexes }) => {
      expect(strokedStrokeIndexes(playingHandicap)).toEqual(strokeIndexes);
    },
  );
});
