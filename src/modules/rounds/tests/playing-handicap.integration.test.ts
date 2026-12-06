import { describe, expect, it } from "vitest";

import { createFixtures } from "@/test/fixtures";
import {
  changeRoundSettings,
  getMatchRounds,
  getRoundById,
  getTournamentRounds,
} from "../server";
import { withRoundFixtures } from "./round-fixtures";

describe("Playing Handicap", () => {
  const fixtures = withRoundFixtures(createFixtures());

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

  describe("Tournament Playing Handicap", () => {
    it("plays scratch with fewer than 2 prior Rounds", async () => {
      const t = await fixtures.tournament();
      const { player, round } = await fixtures.tournamentPlayer(t);
      await fixtures.priorRound(t, player, "2025-06-01", 90);
      await fixtures.completeCard(round.id, 80);

      const { rounds } = await getTournamentRounds(t.tournament.id);

      expect(rounds[0]).toMatchObject({ playingHandicap: 0, netStrokes: 80 });
    });

    it("uses the best 2 of the last 4 prior Rounds", async () => {
      const t = await fixtures.tournament();
      const { player, round } = await fixtures.tournamentPlayer(t);
      // The oldest, and best, Round falls outside the last 4.
      await fixtures.priorRound(t, player, "2025-01-01", 70);
      await fixtures.priorRound(t, player, "2025-02-01", 82);
      await fixtures.priorRound(t, player, "2025-03-01", 78);
      await fixtures.priorRound(t, player, "2025-04-01", 90);
      await fixtures.priorRound(t, player, "2025-05-01", 76);
      await fixtures.completeCard(round.id, 80);

      const [only] = (await getTournamentRounds(t.tournament.id)).rounds;

      // Best two of 82, 78, 90, 76 are 76 and 78: (4 + 6) / 2.
      expect(only.playingHandicap).toBeCloseTo(5);
      expect(only.netStrokes).toBeCloseTo(75);
    });

    it("counts prior Rounds only from the same Club and earlier dates", async () => {
      const t = await fixtures.tournament();
      const { player } = await fixtures.tournamentPlayer(t);
      await fixtures.priorRound(t, player, "2025-02-01", 80);
      await fixtures.priorRound(t, player, "2025-03-01", 84);
      // Neither of these may count: one is after the event, one elsewhere.
      await fixtures.priorRound(t, player, "2026-02-01", 72);
      const elsewhere = await fixtures.tournament({
        date: "2025-04-01",
        on: t,
      });
      const { round: otherClubRound } = await fixtures.tournamentPlayer(
        elsewhere,
        player,
      );
      await fixtures.completeCard(otherClubRound.id, 72);

      const [only] = (await getTournamentRounds(t.tournament.id)).rounds;

      expect(only.playingHandicap).toBeCloseTo(10);
    });

    it("gives each player of the field what they get read alone", async () => {
      const t = await fixtures.tournament();
      const a = await fixtures.tournamentPlayer(t);
      const b = await fixtures.tournamentPlayer(t);
      const c = await fixtures.tournamentPlayer(t);
      await fixtures.priorRound(t, a.player, "2025-02-01", 76);
      await fixtures.priorRound(t, a.player, "2025-03-01", 78);
      await fixtures.priorRound(t, b.player, "2025-02-01", 90);
      await fixtures.priorRound(t, b.player, "2025-03-01", 86);
      await fixtures.priorRound(t, b.player, "2025-04-01", 94);
      await fixtures.completeCard(a.round.id, 80);
      await fixtures.completeCard(b.round.id, 95);

      const { rounds } = await getTournamentRounds(t.tournament.id);
      const handicaps = Object.fromEntries(
        rounds.map((round) => [round.id, round.playingHandicap]),
      );

      expect(handicaps[a.round.id]).toBeCloseTo(5);
      expect(handicaps[b.round.id]).toBeCloseTo(16);
      expect(handicaps[c.round.id]).toBe(0);
      for (const { round } of [a, b, c]) {
        const alone = await getRoundById(round.id);
        expect(alone?.playingHandicap).toBeCloseTo(handicaps[round.id]);
      }
    });
  });

  describe("Match Playing Handicap", () => {
    it("comes from the Player Index Override, or scratch without one", async () => {
      const { match, players } = await fixtures.match(2);
      const [withOverride, without] = players;
      await settings(withOverride.round.id, { playerIndexOverride: 11.3 });
      await fixtures.completeCard(withOverride.round.id, 90);
      await fixtures.completeCard(without.round.id, 90);

      const { rounds } = await getMatchRounds(match.id);
      const byId = new Map(rounds.map((round) => [round.id, round]));

      // 11.3 on a slope 120 tee: 11.3 * 120 / 113 = 12.
      expect(byId.get(withOverride.round.id)?.playingHandicap).toBeCloseTo(12);
      expect(byId.get(withOverride.round.id)?.netStrokes).toBeCloseTo(78);
      expect(byId.get(without.round.id)).toMatchObject({
        playingHandicap: 0,
        netStrokes: 90,
      });
    });
  });

  it("applies no Playing Handicap to a casual Round", async () => {
    const round = await fixtures.casualRound();
    await fixtures.completeCard(round.id, 85);

    const read = await getRoundById(round.id);

    expect(read).toMatchObject({
      totalStrokes: 85,
      isComplete: true,
      playingHandicap: null,
      netStrokes: null,
    });
  });

  describe("handicap details", () => {
    it("marks which prior Rounds were used for the Player Index", async () => {
      const t = await fixtures.tournament();
      const { player, round } = await fixtures.tournamentPlayer(t);
      const used76 = await fixtures.priorRound(t, player, "2025-02-01", 76);
      const unused90 = await fixtures.priorRound(t, player, "2025-03-01", 90);
      const used78 = await fixtures.priorRound(t, player, "2025-04-01", 78);

      const read = await getRoundById(round.id, true);
      const details = read?.handicapDetails;

      expect(
        details?.priorRounds.map((prior) => [
          prior.id,
          prior.usedForPlayerIndex,
        ]),
      ).toEqual([
        [used78.id, true],
        [unused90.id, false],
        [used76.id, true],
      ]);
      expect(details?.priorRounds[0]).toMatchObject({
        courseHandle: t.course.handle,
        totalStrokes: 78,
      });
      // Differentials (113 / 120) * 4 and (113 / 120) * 6, averaged.
      expect(details?.playerIndex).toBeCloseTo((113 / 120) * 5);
      expect(details?.courseHandicap).toBeCloseTo(5);
    });

    it("has none for Match and casual Rounds, or when not asked for", async () => {
      const t = await fixtures.tournament();
      const { round } = await fixtures.tournamentPlayer(t);
      const { players } = await fixtures.match(1);
      const casual = await fixtures.casualRound();

      const [match, single, unasked] = await Promise.all([
        getRoundById(players[0].round.id, true),
        getRoundById(casual.id, true),
        getRoundById(round.id),
      ]);

      expect(match?.handicapDetails).toBeNull();
      expect(single?.handicapDetails).toBeNull();
      expect(unasked?.handicapDetails).toBeNull();
    });
  });
});
