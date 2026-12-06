import { describe, expect, it } from "vitest";

import { createFixtures } from "@/test/fixtures";
import {
  changeRoundSettings,
  getMatchRounds,
  getRoundById,
  getTournamentRounds,
} from "../server";
import { withRoundFixtures } from "./round-fixtures";

describe("Display Rounds", () => {
  const fixtures = withRoundFixtures(createFixtures());

  type Tournament = Awaited<ReturnType<typeof fixtures.tournament>>;

  async function settings(
    roundId: number,
    change: Parameters<typeof changeRoundSettings>[2],
  ) {
    const result = await changeRoundSettings(
      await fixtures.admin(),
      roundId,
      change,
    );
    if (!result.ok) throw new Error(result.error);
  }

  describe("kind", () => {
    it("tags Tournament Rounds, without a Player Index Override", async () => {
      const t = await fixtures.tournament();
      const { round } = await fixtures.tournamentPlayer(t);

      const { rounds } = await getTournamentRounds(t.tournament.id);

      expect(rounds).toHaveLength(1);
      expect(rounds[0]).toMatchObject({
        id: round.id,
        kind: "tournament",
        tournamentId: t.tournament.id,
      });
      expect(rounds[0]).not.toHaveProperty("playerIndexOverride");
    });

    it("tags Match Rounds, with their Player Index Override", async () => {
      const { match, players } = await fixtures.match(1);
      await settings(players[0].round.id, { playerIndexOverride: 8.4 });

      const { rounds } = await getMatchRounds(match.id);

      expect(rounds).toMatchObject([
        { kind: "match", matchId: match.id, playerIndexOverride: 8.4 },
      ]);
    });

    it("tags a single Round by its event", async () => {
      const t = await fixtures.tournament();
      const { round: tournamentRound } = await fixtures.tournamentPlayer(t);
      const { players } = await fixtures.match(1);
      const casual = await fixtures.casualRound();

      const [tournament, match, single] = await Promise.all([
        getRoundById(tournamentRound.id),
        getRoundById(players[0].round.id),
        getRoundById(casual.id),
      ]);

      expect(tournament?.kind).toBe("tournament");
      expect(match).toMatchObject({
        kind: "match",
        playerIndexOverride: null,
      });
      expect(single?.kind).toBe("casual");
      expect(single).not.toHaveProperty("playerIndexOverride");
      expect(await getRoundById(-1)).toBeUndefined();
    });
  });

  describe("details", () => {
    it("gives a Tournament Round its course, Club and Season", async () => {
      const club = await fixtures.club();
      const t = await fixtures.tournament({ club });
      const { round } = await fixtures.tournamentPlayer(t);

      expect(await getRoundById(round.id)).toMatchObject({
        clubId: club.id,
        clubName: club.name,
        tournamentSeason: 1,
        courseHandle: t.course.handle,
        courseName: t.course.name,
        courseImgUrl: t.course.imgUrl,
      });
    });

    it("gives Match and casual Rounds their course, with no Club or Season", async () => {
      const { course, players } = await fixtures.match(1);
      const courseOnly = await fixtures.course();
      const casual = await fixtures.casualRound({
        courseHandle: courseOnly.course.handle,
        teeId: courseOnly.tee.id,
      });

      const [match, single] = await Promise.all([
        getRoundById(players[0].round.id),
        getRoundById(casual.id),
      ]);

      const noClub = { clubId: null, clubName: null, tournamentSeason: null };
      expect(match).toMatchObject({
        ...noClub,
        courseHandle: course.handle,
        courseName: course.name,
        courseImgUrl: course.imgUrl,
      });
      expect(single).toMatchObject({
        ...noClub,
        courseHandle: courseOnly.course.handle,
        courseName: courseOnly.course.name,
        courseImgUrl: courseOnly.course.imgUrl,
      });
    });
  });

  it("sorts by net, then gross, then name, with no net strokes last", async () => {
    const t = await fixtures.tournament();
    const players = [];
    for (const lastName of [
      "Incomplete",
      "Bravo",
      "Alpha",
      "Handicap",
      "Low",
    ]) {
      players.push(
        await fixtures.tournamentPlayer(t, await fixtures.player({ lastName })),
      );
    }
    const [incomplete, bravo, alpha, handicap, low] = players;
    await fixtures.scores(incomplete.round.id, [{ hole: 1, strokes: 3 }]);
    await fixtures.completeCard(bravo.round.id, 77);
    await fixtures.completeCard(alpha.round.id, 77);
    // Net 75 off gross 80 ranks behind a scratch 75.
    await fixtures.priorRound(t, handicap.player, "2025-02-01", 76);
    await fixtures.priorRound(t, handicap.player, "2025-03-01", 78);
    await fixtures.completeCard(handicap.round.id, 80);
    await fixtures.completeCard(low.round.id, 75);

    const { rounds } = await getTournamentRounds(t.tournament.id);

    expect(rounds.map((round) => round.lastName)).toEqual([
      "Low",
      "Handicap",
      "Alpha",
      "Bravo",
      "Incomplete",
    ]);
  });

  it("carries each Round's per-hole scores and Greenies", async () => {
    const { match, players } = await fixtures.match(2);
    const mate = players[1];
    await fixtures.scores(mate.round.id, [
      { hole: 1, strokes: 5, putts: 2 },
      { hole: 3, strokes: 3, putts: 1 },
    ]);
    await fixtures.greenie(mate.round.id, 3, { feet: 12, inches: 6 });

    const { rounds } = await getMatchRounds(match.id);

    expect(rounds.find((round) => round.id === mate.round.id)).toMatchObject({
      playerId: mate.player.id,
      scores: [
        { hole: 1, par: 4, strokes: 5, putts: 2 },
        { hole: 3, par: 3, strokes: 3, putts: 1 },
      ],
      greenies: [{ hole: 3, feet: 12, inches: 6 }],
    });
  });

  it("gives a Round with no scores, Greenies or yards empty lists", async () => {
    const { match, players } = await fixtures.match(1);

    const { rounds } = await getMatchRounds(match.id);

    expect(rounds).toMatchObject([
      { id: players[0].round.id, scores: [], greenies: [], yards: [] },
    ]);
  });

  describe("course data", () => {
    async function yardage(
      t: Tournament,
      teeId: number,
      firstHoleYards: number,
    ) {
      await fixtures.yardages(
        t.course.handle,
        teeId,
        Array.from({ length: 18 }, (_, index) => firstHoleYards + index),
      );
    }

    it("returns holes with par and handicap, and tees with total yards", async () => {
      const t = await fixtures.tournament();
      const white = await fixtures.tee(t.course.handle);
      await yardage(t, t.tee.id, 400);

      const { course } = await getTournamentRounds(t.tournament.id);

      expect(course.holes).toHaveLength(18);
      expect(course.holes[0]).toEqual({ hole: 1, par: 4, strokeIndex: 1 });
      expect(course.holes[2]).toEqual({ hole: 3, par: 3, strokeIndex: 3 });
      // 400 + 401 + ... + 417.
      expect(course.tees).toMatchObject([
        { id: t.tee.id, name: "Blue", totalYards: 7353 },
        { id: white.id, name: "White", totalYards: null },
      ]);
    });

    it("gives each Round the yards of its own tee", async () => {
      const t = await fixtures.tournament();
      const white = await fixtures.tee(t.course.handle);
      await yardage(t, t.tee.id, 400);
      await yardage(t, white.id, 300);
      const blue = await fixtures.tournamentPlayer(t);
      const onWhite = await fixtures.tournamentPlayer(t);
      await settings(onWhite.round.id, { teeId: white.id });

      const { rounds } = await getTournamentRounds(t.tournament.id);
      const byId = new Map(rounds.map((round) => [round.id, round]));

      expect(byId.get(blue.round.id)?.yards).toHaveLength(18);
      expect(byId.get(blue.round.id)?.yards[0]).toEqual({
        hole: 1,
        yards: 400,
      });
      expect(byId.get(onWhite.round.id)?.yards).toHaveLength(18);
      expect(byId.get(onWhite.round.id)?.yards[17]).toEqual({
        hole: 18,
        yards: 317,
      });
    });

    it("still has the course for an event with no Rounds", async () => {
      const { match } = await fixtures.match(0);

      const read = await getMatchRounds(match.id);

      expect(read.rounds).toEqual([]);
      expect(read.course.holes).toHaveLength(18);
      expect(read.course.tees).toHaveLength(1);
    });
  });
});
