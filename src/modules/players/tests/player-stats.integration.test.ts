import { describe, expect, it, vi } from "vitest";

import { createFixtures } from "@/test/fixtures";
import * as players from "../server";

const { auth } = vi.hoisted(() => ({ auth: vi.fn() }));
vi.mock("@/auth", () => ({ auth }));

describe("Player stats", () => {
  const fixtures = createFixtures();

  type Player = Awaited<ReturnType<typeof fixtures.player>>;

  async function round(player: Player) {
    const t = await fixtures.tournament();
    return (await fixtures.tournamentPlayer(t, player)).round;
  }

  async function card(
    roundId: number,
    {
      strokes,
      putts,
      holes = 18,
    }: { strokes: number; putts: number | null; holes?: number },
  ) {
    await fixtures.scores(
      roundId,
      Array.from({ length: holes }, (_, index) => ({
        hole: index + 1,
        strokes,
        putts: index === 17 ? putts : (putts ?? 2),
      })),
    );
  }

  describe("getPlayerRoundsById", () => {
    it("lists the Player's Rounds newest first, with Course and Club", async () => {
      const player = await fixtures.player();
      const t = await fixtures.tournament();
      const { round: tournamentRound } = await fixtures.tournamentPlayer(
        t,
        player,
      );
      const casual = await fixtures.casualRound({
        playerId: player.id,
        date: "2026-02-01",
      });
      await card(tournamentRound.id, { strokes: 4, putts: 2 });
      await fixtures.casualRound(); // someone else's

      expect(await players.getPlayerRoundsById(player.id)).toEqual([
        expect.objectContaining({
          id: casual.id,
          tournamentId: null,
          tournamentSeason: null,
          clubName: null,
          totalStrokes: 0,
          totalPutts: 0,
        }),
        {
          id: tournamentRound.id,
          date: tournamentRound.date,
          courseName: t.course.name,
          courseImgUrl: t.course.imgUrl,
          tournamentId: t.tournament.id,
          tournamentSeason: 1,
          clubName: t.club.handle,
          totalStrokes: 72,
          totalPutts: 36,
        },
      ]);
    });
  });

  describe("getPlayerStatsById", () => {
    it("averages strokes over Complete Rounds and putts over Rounds with all 18 putts", async () => {
      const player = await fixtures.player();
      const complete = await round(player);
      await card(complete.id, { strokes: 4, putts: 2 }); // 72 strokes, 36 putts
      const missingPutt = await round(player);
      await card(missingPutt.id, { strokes: 5, putts: null }); // 90 strokes, 17 putts recorded
      const partial = await round(player);
      await card(partial.id, { strokes: 3, putts: 1, holes: 9 });
      await fixtures.greenie(complete.id, 3, { feet: 4, inches: 0 });

      expect(await players.getPlayerStatsById(player.id)).toEqual({
        roundsCount: 3,
        averageStrokes: 81,
        averagePutts: 36,
        averageGreeniesPerRound: 1 / 3,
      });
    });

    it("has empty averages with no Rounds", async () => {
      const player = await fixtures.player();
      expect(await players.getPlayerStatsById(player.id)).toEqual({
        roundsCount: 0,
        averageStrokes: null,
        averagePutts: null,
        averageGreeniesPerRound: null,
      });
    });
  });
});
