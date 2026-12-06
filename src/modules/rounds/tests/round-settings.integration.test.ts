import { describe, expect, it } from "vitest";

import { required } from "@/lib/required";
import { createFixtures, PAR_THREE_HOLES } from "@/test/fixtures";
import * as rounds from "../server";

describe("Round settings", () => {
  const fixtures = createFixtures();

  const PAR_THREE = PAR_THREE_HOLES[0];

  async function scorecardOf(roundId: number) {
    const round = await rounds.getRoundById(roundId);
    return { scores: round?.scores ?? [], greenies: round?.greenies ?? [] };
  }

  async function holeOf(roundId: number, hole: number) {
    const scorecard = await scorecardOf(roundId);
    const score = scorecard.scores.find((s) => s.hole === hole);
    return { strokes: score?.strokes ?? null, putts: score?.putts ?? null };
  }

  async function greenieOf(roundId: number, hole: number) {
    const scorecard = await scorecardOf(roundId);
    const greenie = scorecard.greenies.find((g) => g.hole === hole);
    return greenie ? { feet: greenie.feet, inches: greenie.inches } : null;
  }

  async function settingsOf(roundId: number) {
    const round = required(await rounds.getRoundById(roundId), "round");
    return {
      teeId: round.teeId,
      playerIndexOverride:
        round.kind === "match" ? round.playerIndexOverride : null,
    };
  }

  const CANNOT_MANAGE = "You can't change this Round's settings.";

  describe("change Round settings", () => {
    it("keeps a Pairing mate's live score when the Round's player changes tees", async () => {
      const t = await fixtures.tournament();
      const player = await fixtures.tournamentPlayer(t);
      const mate = await fixtures.tournamentPlayer(t);
      await fixtures.pairing(t.tournament.id, [player.round.id, mate.round.id]);
      const white = await fixtures.tee(t.course.handle);
      await rounds.recordScorecardChanges(player.player.id, {
        scores: [{ roundId: player.round.id, hole: 1, strokes: 5, putts: 2 }],
      });
      // Entered from the mate's phone after the player's page loaded.
      await rounds.recordScorecardChanges(mate.player.id, {
        scores: [{ roundId: player.round.id, hole: 2, strokes: 3, putts: 1 }],
        greenies: [
          {
            roundId: player.round.id,
            hole: PAR_THREE,
            distance: { feet: 9, inches: 2 },
          },
        ],
      });

      expect(
        await rounds.changeRoundSettings(player.player.id, player.round.id, {
          teeId: white.id,
        }),
      ).toEqual({ ok: true });

      expect((await settingsOf(player.round.id)).teeId).toBe(white.id);
      expect(await holeOf(player.round.id, 1)).toEqual({
        strokes: 5,
        putts: 2,
      });
      expect(await holeOf(player.round.id, 2)).toEqual({
        strokes: 3,
        putts: 1,
      });
      expect(await greenieOf(player.round.id, PAR_THREE)).toEqual({
        feet: 9,
        inches: 2,
      });
    });

    it("rejects a tee from another course", async () => {
      const t = await fixtures.tournament();
      const player = await fixtures.tournamentPlayer(t);
      const { tee: elsewhere } = await fixtures.course();

      expect(
        await rounds.changeRoundSettings(player.player.id, player.round.id, {
          teeId: elsewhere.id,
        }),
      ).toMatchObject({
        ok: false,
        error: "Selected tees do not belong to this course.",
      });
      expect((await settingsOf(player.round.id)).teeId).toBe(t.tee.id);
    });

    it("rejects a Player Index Override on a non-Match Round", async () => {
      const t = await fixtures.tournament();
      const player = await fixtures.tournamentPlayer(t);
      const white = await fixtures.tee(t.course.handle);

      expect(
        await rounds.changeRoundSettings(player.player.id, player.round.id, {
          teeId: white.id,
          playerIndexOverride: 12.3,
        }),
      ).toMatchObject({
        ok: false,
        error: "A Player Index Override can only be set on a Match Round.",
      });
      expect(await settingsOf(player.round.id)).toEqual({
        teeId: t.tee.id,
        playerIndexOverride: null,
      });
    });

    it("sets and clears a Player Index Override on a Match Round", async () => {
      const { players } = await fixtures.match(2);
      const [a] = players;

      await rounds.changeRoundSettings(a.player.id, a.round.id, {
        playerIndexOverride: 12.3,
      });
      expect((await settingsOf(a.round.id)).playerIndexOverride).toBe(12.3);

      await rounds.changeRoundSettings(a.player.id, a.round.id, {
        playerIndexOverride: null,
      });
      expect((await settingsOf(a.round.id)).playerIndexOverride).toBeNull();
    });

    it("keeps the Player Index Override when only the tee changes", async () => {
      const { players, match } = await fixtures.match(1);
      const [a] = players;
      const white = await fixtures.tee(match.courseHandle);
      await rounds.changeRoundSettings(a.player.id, a.round.id, {
        playerIndexOverride: 12.3,
      });

      expect(
        await rounds.changeRoundSettings(a.player.id, a.round.id, {
          teeId: white.id,
        }),
      ).toEqual({ ok: true });
      expect(await settingsOf(a.round.id)).toEqual({
        teeId: white.id,
        playerIndexOverride: 12.3,
      });
    });

    it("accepts a change of nothing, changing nothing", async () => {
      const { players } = await fixtures.match(1);
      const [a] = players;
      await rounds.changeRoundSettings(a.player.id, a.round.id, {
        playerIndexOverride: 12.3,
      });

      expect(
        await rounds.changeRoundSettings(a.player.id, a.round.id, {}),
      ).toEqual({ ok: true });
      expect(await settingsOf(a.round.id)).toEqual({
        teeId: a.round.teeId,
        playerIndexOverride: 12.3,
      });
    });

    it("reports a Round that doesn't exist", async () => {
      const player = await fixtures.player();

      expect(
        await rounds.changeRoundSettings(player.id, 2_147_483_000, {
          teeId: 1,
        }),
      ).toMatchObject({ ok: false, error: "Round not found." });
    });

    it("gives a Scorer who can't manage the Round a distinct error", async () => {
      const { players, match } = await fixtures.match(2);
      const [a, b] = players;
      const white = await fixtures.tee(match.courseHandle);

      expect(
        await rounds.changeRoundSettings(b.player.id, a.round.id, {
          teeId: white.id,
        }),
      ).toMatchObject({ ok: false, error: CANNOT_MANAGE });
      expect((await settingsOf(a.round.id)).teeId).not.toBe(white.id);
    });

    it("reports not found to someone who can't score the Round", async () => {
      const t = await fixtures.tournament();
      const player = await fixtures.tournamentPlayer(t);
      const stranger = await fixtures.tournamentPlayer(t);

      expect(
        await rounds.changeRoundSettings(stranger.player.id, player.round.id, {
          teeId: t.tee.id,
        }),
      ).toMatchObject({ ok: false, error: "Round not found." });
    });
  });
});
