import { describe, expect, it } from "vitest";

import { required } from "@/lib/required";
import { getMatchById, updateMatch } from "@/modules/matches/server";
import {
  getTournamentById,
  updateTournament,
} from "@/modules/tournaments/server";
import {
  holdTransaction,
  lockRowsWhere,
  waitForLockWaits,
} from "@/test/db/locks";
import { withTransaction } from "@/test/db/connections";
import { createFixtures } from "@/test/fixtures";
import * as eventRounds from "../server";
import { changeRoundSettings, recordScorecardChanges } from "../server";

describe("Event Rounds", () => {
  const fixtures = createFixtures();

  async function roundRow(id: number) {
    return (await eventRounds.getRoundById(id)) ?? null;
  }

  describe("event Round helpers", () => {
    it("inserts Tournament Rounds on the Tournament's course, tee and date", async () => {
      const t = await fixtures.tournament();
      const a = await fixtures.player();
      const b = await fixtures.player();

      const inserted = await withTransaction((tx) =>
        eventRounds.insertEventRounds(tx, { tournamentId: t.tournament.id }, [
          a.id,
          b.id,
        ]),
      );

      expect(inserted).toHaveLength(2);
      for (const round of inserted) {
        expect(await roundRow(round.id)).toMatchObject({
          kind: "tournament",
          tournamentId: t.tournament.id,
          courseId: t.course.id,
          teeId: t.tee.id,
          date: t.tournament.date,
        });
      }
      expect(inserted.map((round) => round.playerId).sort()).toEqual(
        [a.id, b.id].sort(),
      );
    });

    it("skips players who already have a Round in the event", async () => {
      const t = await fixtures.tournament();
      const existing = await fixtures.tournamentPlayer(t);
      const newcomer = await fixtures.player();

      const inserted = await withTransaction((tx) =>
        eventRounds.insertEventRounds(tx, { tournamentId: t.tournament.id }, [
          existing.player.id,
          newcomer.id,
        ]),
      );

      expect(inserted.map((round) => round.playerId)).toEqual([newcomer.id]);
    });

    it("inserts Match Rounds on the Match's course and date with the given tee", async () => {
      const { match } = await fixtures.match(1);
      const white = await fixtures.tee(match.courseHandle);
      const player = await fixtures.player();

      const [inserted] = await withTransaction((tx) =>
        eventRounds.insertEventRounds(
          tx,
          { matchId: match.id, teeId: white.id },
          [player.id],
        ),
      );

      expect(await roundRow(inserted.id)).toMatchObject({
        kind: "match",
        matchId: match.id,
        playerId: player.id,
        courseId: match.courseId,
        teeId: white.id,
        date: match.date,
      });
    });

    it("inserts nothing for no players", async () => {
      const t = await fixtures.tournament();

      expect(
        await withTransaction((tx) =>
          eventRounds.insertEventRounds(
            tx,
            { tournamentId: t.tournament.id },
            [],
          ),
        ),
      ).toEqual([]);
    });

    it("throws for an event that doesn't exist", async () => {
      const player = await fixtures.player();

      await expect(
        withTransaction((tx) =>
          eventRounds.insertEventRounds(tx, { tournamentId: 2_147_483_000 }, [
            player.id,
          ]),
        ),
      ).rejects.toThrow("Event not found.");
    });

    it("deletes a Match's Rounds", async () => {
      const { match, players } = await fixtures.match(2);

      await withTransaction((tx) =>
        eventRounds.deleteEventRounds(tx, { matchId: match.id }),
      );

      for (const p of players) expect(await roundRow(p.round.id)).toBeNull();
    });
  });

  describe("editEvent", () => {
    type TournamentFixture = Awaited<ReturnType<typeof fixtures.tournament>>;

    // Only a Tournament write may change its row, so the edit goes through it.
    async function editTournament(
      t: TournamentFixture,
      next: { courseHandle?: string; teeId?: number; date?: string },
    ) {
      const admin = await fixtures.admin();
      return updateTournament(admin, {
        id: t.tournament.id,
        clubHandle: t.club.handle,
        seasonId: required(t.tournament.seasonId, "season"),
        courseHandle: t.course.handle,
        teeId: t.tee.id,
        date: t.tournament.date.toISOString().slice(0, 10),
        ...next,
      });
    }

    async function score(roundId: number) {
      await fixtures.scores(roundId, [{ hole: 1, strokes: 4, putts: 2 }]);
    }

    it("moves every unscored Tournament Round to the new course and the Tournament's tee", async () => {
      const t = await fixtures.tournament();
      const a = await fixtures.tournamentPlayer(t);
      const b = await fixtures.tournamentPlayer(t);
      const next = await fixtures.course();

      expect(
        await editTournament(t, {
          courseHandle: next.course.handle,
          teeId: next.tee.id,
        }),
      ).toEqual({ ok: true });

      for (const p of [a, b]) {
        expect(await roundRow(p.round.id)).toMatchObject({
          courseId: next.course.id,
          teeId: next.tee.id,
          date: t.tournament.date,
        });
      }
    });

    async function greenie(roundId: number) {
      await fixtures.greenie(roundId, 3, { feet: 6, inches: 0 });
    }

    it("refuses a course change naming the players with scores or only Greenies, changing nothing", async () => {
      const t = await fixtures.tournament();
      const scored = await fixtures.tournamentPlayer(t);
      const greenieOnly = await fixtures.tournamentPlayer(t);
      const unscored = await fixtures.tournamentPlayer(t);
      await score(scored.round.id);
      await greenie(greenieOnly.round.id);
      const next = await fixtures.course();

      const result = await editTournament(t, {
        courseHandle: next.course.handle,
        teeId: next.tee.id,
      });

      if (result.ok) throw new Error("course change was allowed");
      const message = result.error;
      expect(message).toMatch(
        /^Can't change the course: Player [\w-]+, Player [\w-]+ already have scores or Greenies\.$/,
      );
      expect(message).toContain(`Player ${scored.player.lastName}`);
      expect(message).toContain(`Player ${greenieOnly.player.lastName}`);
      expect(message).not.toContain(unscored.player.lastName);
      expect((await getTournamentById(t.tournament.id))?.courseId).toBe(
        t.course.id,
      );
      for (const p of [scored, greenieOnly, unscored]) {
        expect(await roundRow(p.round.id)).toMatchObject({
          courseId: t.course.id,
          teeId: t.tee.id,
        });
      }
    });

    it("refuses a course change when the only Round has just Greenies", async () => {
      const t = await fixtures.tournament();
      const p = await fixtures.tournamentPlayer(t);
      await greenie(p.round.id);
      const next = await fixtures.course();

      expect(
        await editTournament(t, {
          courseHandle: next.course.handle,
          teeId: next.tee.id,
        }),
      ).toEqual({
        ok: false,
        error: expect.stringContaining(
          `Player ${p.player.lastName} already has scores or Greenies`,
        ),
      });
    });

    it("refuses a course change behind a scorecard write in flight, keeping its score on the old course", async () => {
      const t = await fixtures.tournament();
      const p = await fixtures.tournamentPlayer(t);
      // Filling in an existing hole row never touches the Round's foreign key.
      await fixtures.scores(p.round.id, [{ hole: 1, strokes: null }]);
      const next = await fixtures.course();
      // Pins the hole row so the scorecard write stalls mid-transaction.
      const pin = await holdTransaction((tx) =>
        lockRowsWhere(tx, "round_scores", { round_id: p.round.id, hole: 1 }),
      );

      const writing = recordScorecardChanges(p.player.id, {
        scores: [{ roundId: p.round.id, hole: 1, strokes: 4 }],
      });
      let editing: Promise<unknown> | undefined;
      try {
        await waitForLockWaits("round_scores", 1);
        editing = editTournament(t, {
          courseHandle: next.course.handle,
          teeId: next.tee.id,
        });
        await waitForLockWaits("rounds", 1);
      } finally {
        pin.release();
        await pin.done;
      }
      const [write, edit] = await Promise.all([writing, editing]);

      expect(write).toEqual({ ok: true });
      expect(edit).toEqual({
        ok: false,
        error: expect.stringContaining("already has scores or Greenies"),
      });
      expect(await roundRow(p.round.id)).toMatchObject({
        courseId: t.course.id,
        teeId: t.tee.id,
      });
    });

    it("carries a date change to every Round, scored or not", async () => {
      const t = await fixtures.tournament();
      const scored = await fixtures.tournamentPlayer(t);
      const unscored = await fixtures.tournamentPlayer(t);
      await score(scored.round.id);
      const date = new Date("2026-02-14T00:00:00.000Z");

      expect(await editTournament(t, { date: "2026-02-14" })).toEqual({
        ok: true,
      });

      for (const p of [scored, unscored]) {
        expect(await roundRow(p.round.id)).toMatchObject({
          date,
          courseId: t.course.id,
        });
      }
    });

    it("moves unscored Rounds on the old Tournament tee and leaves player-chosen and scored tees", async () => {
      const t = await fixtures.tournament();
      const onEventTee = await fixtures.tournamentPlayer(t);
      const chosen = await fixtures.tournamentPlayer(t);
      const scored = await fixtures.tournamentPlayer(t);
      await score(scored.round.id);
      const red = await fixtures.tee(t.course.handle, "Red");
      expect(
        await changeRoundSettings(chosen.player.id, chosen.round.id, {
          teeId: red.id,
        }),
      ).toEqual({ ok: true });
      const white = await fixtures.tee(t.course.handle);

      expect(await editTournament(t, { teeId: white.id })).toEqual({
        ok: true,
      });

      expect((await roundRow(onEventTee.round.id))?.teeId).toBe(white.id);
      expect((await roundRow(chosen.round.id))?.teeId).toBe(red.id);
      expect((await roundRow(scored.round.id))?.teeId).toBe(t.tee.id);
    });

    it("hands the edit the Event's schedule as it was before the edit", async () => {
      const t = await fixtures.tournament();
      const seen: unknown[] = [];

      await eventRounds.editEvent(
        { tournamentId: t.tournament.id },
        async (_tx, previous) => {
          seen.push(previous);
          return null;
        },
      );

      expect(seen).toEqual([
        { courseId: t.course.id, date: t.tournament.date, teeId: t.tee.id },
      ]);
    });

    it("rolls back the edit and returns its refusal", async () => {
      const t = await fixtures.tournament();
      const player = await fixtures.player();

      const result = await eventRounds.editEvent(
        { tournamentId: t.tournament.id },
        async (tx) => {
          await eventRounds.insertEventRounds(
            tx,
            { tournamentId: t.tournament.id },
            [player.id],
          );
          return "Not today.";
        },
      );

      expect(result).toEqual({ ok: false, error: "Not today." });
      expect((await getTournamentById(t.tournament.id))?.rounds).toHaveLength(
        0,
      );
    });

    it("refuses an Event that doesn't exist without running the edit", async () => {
      let ran = false;
      const edit = async () => {
        ran = true;
        return null;
      };

      expect(
        await eventRounds.editEvent({ tournamentId: 999_999 }, edit),
      ).toEqual({ ok: false, error: "Tournament not found." });
      expect(
        await eventRounds.editEvent({ matchId: 999_999, teeId: 1 }, edit),
      ).toEqual({ ok: false, error: "Match not found." });
      expect(ran).toBe(false);
    });

    it("lets errors other than a refusal through", async () => {
      const t = await fixtures.tournament();

      await expect(
        eventRounds.editEvent({ tournamentId: t.tournament.id }, async () => {
          throw new Error("boom");
        }),
      ).rejects.toThrow("boom");
    });

    describe("Match", () => {
      type MatchFixture = Awaited<ReturnType<typeof fixtures.match>>;

      function editMatch(
        m: MatchFixture,
        next: Partial<Parameters<typeof updateMatch>[1]>,
      ) {
        return updateMatch(m.creator.id, {
          id: m.match.id,
          date: "2026-01-01",
          courseHandle: m.match.courseHandle,
          format: m.match.format,
          teeId: m.tee.id,
          playerIds: m.players.map((p) => p.player.id),
          teamOnePlayerIds: [],
          teamTwoPlayerIds: [],
          teamOneRoundIds: [],
          teamTwoRoundIds: [],
          ...next,
        });
      }

      it("moves unscored Rounds to the new course and the submitted tee", async () => {
        const m = await fixtures.match(2);
        const next = await fixtures.course();

        expect(
          await editMatch(m, {
            courseHandle: next.course.handle,
            teeId: next.tee.id,
          }),
        ).toEqual({ ok: true });

        for (const p of m.players) {
          expect(await roundRow(p.round.id)).toMatchObject({
            courseHandle: next.course.handle,
            teeId: next.tee.id,
          });
        }
      });

      it("refuses a course change once any Round has scores", async () => {
        const m = await fixtures.match(2);
        await score(m.players[0].round.id);
        const next = await fixtures.course();

        expect(
          await editMatch(m, {
            courseHandle: next.course.handle,
            teeId: next.tee.id,
          }),
        ).toEqual({
          ok: false,
          error: expect.stringContaining("already has scores or Greenies"),
        });
        expect((await getMatchById(m.match.id))?.courseId).toBe(
          m.match.courseId,
        );
        for (const p of m.players) {
          expect((await roundRow(p.round.id))?.courseId).toBe(m.match.courseId);
        }
      });

      it("carries a date change to every Round, scored or not, keeping tees", async () => {
        const m = await fixtures.match(2);
        await score(m.players[0].round.id);
        const other = await fixtures.tee(m.match.courseHandle);
        const date = new Date("2026-03-01T00:00:00.000Z");

        expect(
          await editMatch(m, { date: "2026-03-01", teeId: other.id }),
        ).toEqual({ ok: true });

        for (const p of m.players) {
          expect(await roundRow(p.round.id)).toMatchObject({
            date,
            teeId: p.round.teeId,
          });
        }
      });
    });
  });
});
