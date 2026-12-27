import { describe, expect, it } from "vitest";

import {
  formatNetToPar,
  tournamentLeaderboard,
  tournamentRankingByStrokes,
} from "@/modules/tournaments";

function round(
  playerId: string,
  playingHandicap: number,
  strokes: (number | null)[],
) {
  const totalStrokes = strokes.reduce<number>((sum, n) => sum + (n ?? 0), 0);
  return {
    playerId,
    firstName: null,
    lastName: playerId,
    username: null,
    playingHandicap,
    totalStrokes,
    isComplete: strokes.length === 18 && !strokes.includes(null),
    netStrokes: totalStrokes - playingHandicap,
    scores: strokes.map((score, index) => ({
      par: 4,
      strokeIndex: index + 1,
      strokes: score,
    })),
  };
}

const holes = (count: number, strokes: number) =>
  Array.from({ length: count }, () => strokes);

const standing = (rounds: ReturnType<typeof round>[]) =>
  tournamentLeaderboard(rounds).map(
    ({ round: { playerId }, thru, netToPar }) => ({ playerId, thru, netToPar }),
  );

describe("tournamentLeaderboard", () => {
  it("compares Players on the holes each has played, after their strokes there", () => {
    expect(
      standing([
        round("scratch", 0, holes(9, 4)),
        round("bogey", 18, [4, 5, 5]),
        round("plus", 0, [5]),
      ]),
    ).toEqual([
      { playerId: "bogey", thru: 3, netToPar: -1 },
      { playerId: "scratch", thru: 9, netToPar: 0 },
      { playerId: "plus", thru: 1, netToPar: 1 },
    ]);
  });

  it.each([
    [2, [-1, -1, 0]],
    [1.25, [-1, -0.25, 0]],
    [19, [-2, -1, -1]],
    [0, [0, 0, 0]],
  ])(
    "gives a Playing Handicap of %d to the hardest holes first",
    (handicap, expected) => {
      const perHole = [0, 1, 2].map((played) => {
        const strokes = [null, null, null].map((_, hole) =>
          hole === played ? 4 : null,
        );
        return standing([round("a", handicap, strokes)])[0].netToPar;
      });
      expect(perHole.map((net) => net + 0)).toEqual(expected);
    },
  );

  it("takes a plus Player's strokes back on the easiest holes first", () => {
    const only = (played: number) =>
      standing([
        round(
          "plus",
          -1.5,
          holes(18, 4).map((score, hole) => (hole === played ? score : null)),
        ),
      ])[0].netToPar;
    expect(only(17)).toBe(1);
    expect(only(16)).toBe(0.5);
    expect(only(15)).toBeCloseTo(0);
  });

  it.each([-3.4, 0, 7.9, 13.2, 18, 36.7])(
    "ends 18 holes on net strokes for a Playing Handicap of %d",
    (handicap) => {
      const [entry] = standing([round("a", handicap, holes(18, 5))]);
      expect(entry.thru).toBe(18);
      expect(entry.netToPar).toBeCloseTo(90 - handicap - 72);
    },
  );

  it("finishes in the Tournament Ranking's order", () => {
    const rounds = [
      round("a", 0, holes(18, 4)),
      round("b", 13.2, holes(18, 5)),
      round("c", 18, holes(18, 5)),
      round("d", 20.6, holes(18, 5)),
    ];
    const ids = tournamentLeaderboard(rounds).map(
      (entry) => entry.round.playerId,
    );
    expect(ids).toEqual(["d", "a", "c", "b"]);
    expect(ids).toEqual(
      tournamentRankingByStrokes(rounds).map(({ playerId }) => playerId),
    );
  });

  it("breaks a tie by holes played, then gross, then Player", () => {
    expect(
      standing([
        round("early", 0, holes(2, 4)),
        round("z", 0, holes(3, 4)),
        round("b", 0, holes(3, 4)),
        round("high", 3, holes(3, 5)),
      ]).map(({ playerId }) => playerId),
    ).toEqual(["b", "z", "high", "early"]);
  });

  it("shares a position between equal Net to Par, whatever orders them", () => {
    expect(
      tournamentLeaderboard([
        round("leader", 0, holes(3, 3)),
        round("early", 0, holes(2, 4)),
        round("even", 0, holes(3, 4)),
        round("high", 3, holes(3, 5)),
        round("last", 0, holes(3, 5)),
      ]).map(({ round: { playerId }, position, tied }) => [
        playerId,
        position,
        tied,
      ]),
    ).toEqual([
      ["leader", 1, false],
      ["even", 2, true],
      ["high", 2, true],
      ["early", 2, true],
      ["last", 5, false],
    ]);
  });

  it("ties net scores that differ only by decimal arithmetic", () => {
    expect(
      standing([
        round("a", 13.2, holes(18, 5)),
        round("b", 13.2 - 18, holes(18, 4)),
      ]).map(({ netToPar }) => netToPar),
    ).toEqual([4.8, 4.8]);
  });

  it("leaves out Rounds with no hole scored", () => {
    expect(standing([round("a", 5, [null]), round("b", 5, [])])).toEqual([]);
  });

  it("skips a hole its Course gives no par or Stroke Index", () => {
    const entry = round("a", 0, [5, 5, 5]);
    const scores = [
      { ...entry.scores[0], par: null },
      { ...entry.scores[1], strokeIndex: null },
      entry.scores[2],
    ];
    expect(tournamentLeaderboard([{ ...entry, scores }])).toMatchObject([
      { thru: 1, netToPar: 1 },
    ]);
  });
});

describe("formatNetToPar", () => {
  it.each([
    [0, "E"],
    [0.04, "E"],
    [-0.04, "E"],
    [4, "+4.0"],
    [-2.25, "−2.3"],
    [0.1, "+0.1"],
  ])("shows %d as %s", (netToPar, expected) => {
    expect(formatNetToPar(netToPar)).toBe(expected);
  });
});
