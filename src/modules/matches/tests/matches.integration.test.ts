import { afterEach, describe, expect, it } from "vitest";

import { pgCode } from "@/lib/pg-errors";
import { required } from "@/lib/required";
import * as matches from "@/modules/matches/server";
import { deleteRound, getActiveRoundForPlayer } from "@/modules/rounds/server";
import { failMatchWrites } from "@/test/db/faults";
import { createFixtures } from "@/test/fixtures";
import { withMatchFixtures } from "./match-fixtures";

describe("Matches", () => {
  const fixtures = withMatchFixtures(createFixtures());
  const { players, create, matchRounds, matchRow, teams } = fixtures;

  describe("create Match", () => {
    it("creates the Match and its Rounds on the tee", async () => {
      const c = await fixtures.course();
      const [a, b] = await players(2);

      const result = await create(a.id, c, "singles_match_play", [a.id, b.id]);

      if (!result.ok || result.id == null) throw new Error("not created");
      expect(await matchRow(result.id)).toMatchObject({
        createdByPlayerId: a.id,
        courseId: c.course.id,
        format: "singles_match_play",
      });
      const rounds = await matchRounds(result.id);
      expect(rounds.map((r) => r.playerId).sort()).toEqual([a.id, b.id].sort());
      for (const r of rounds) expect(r.teeId).toBe(c.tee.id);
    });

    it("creates Four-Ball teams from the chosen players", async () => {
      const c = await fixtures.course();
      const [a, b, d, e] = await players(4);

      const result = await create(
        a.id,
        c,
        "four_ball_match_play",
        [a.id, b.id, d.id, e.id],
        [
          [a.id, d.id],
          [b.id, e.id],
        ],
      );

      if (!result.ok || result.id == null) throw new Error("not created");
      expect(await teams(result.id)).toEqual({
        "Team A": [a.id, d.id].sort(),
        "Team B": [b.id, e.id].sort(),
      });
    });

    it("refuses a tee from another course", async () => {
      const c = await fixtures.course();
      const other = await fixtures.course();
      const [a, b] = await players(2);

      expect(
        await create(a.id, { ...c, tee: other.tee }, "singles_match_play", [
          a.id,
          b.id,
        ]),
      ).toEqual({
        ok: false,
        error: "Selected tee does not belong to this course.",
      });
    });

    it("refuses a course that does not exist", async () => {
      const c = await fixtures.course();
      const [a, b] = await players(2);
      const missing = {
        ...c,
        course: { ...c.course, handle: `missing-${crypto.randomUUID()}` },
      };

      expect(
        await create(a.id, missing, "singles_match_play", [a.id, b.id]),
      ).toEqual({ ok: false, error: "Selected course does not exist." });
    });

    it("refuses a player who no longer exists", async () => {
      const c = await fixtures.course();
      const [a] = await players(1);

      expect(
        await create(a.id, c, "singles_match_play", [
          a.id,
          crypto.randomUUID(),
        ]),
      ).toEqual({
        ok: false,
        error: "One or more selected players no longer exist.",
      });
    });

    it.each([
      [
        "singles_match_play",
        3,
        "Singles match play requires exactly 2 players.",
      ],
      [
        "three_ball_match_play",
        2,
        "Three-ball match play requires exactly 3 players.",
      ],
      [
        "four_ball_match_play",
        3,
        "Four-ball match play requires exactly 4 players.",
      ],
    ] as const)(
      "refuses a %s with %i players",
      async (format, count, error) => {
        const c = await fixtures.course();
        const list = await players(count);
        const ids = list.map((p) => p.id);

        expect(
          await create(ids[0], c, format, ids, [ids.slice(0, 2), ids.slice(2)]),
        ).toEqual({ ok: false, error });
      },
    );

    it.each([
      ["in place of the other", (a: string) => [a, a]],
      ["on top of the other", (a: string, b: string) => [a, b, a]],
    ])("refuses the same player twice, %s", async (_, roster) => {
      const c = await fixtures.course();
      const [a, b] = await players(2);

      expect(
        await create(a.id, c, "singles_match_play", roster(a.id, b.id)),
      ).toEqual({
        ok: false,
        error: "Singles match play requires exactly 2 players.",
      });
    });

    it("refuses a Four-Ball whose teams do not split the players 2 and 2", async () => {
      const c = await fixtures.course();
      const [a, b, d, e] = await players(4);

      expect(
        await create(
          a.id,
          c,
          "four_ball_match_play",
          [a.id, b.id, d.id, e.id],
          [[a.id, b.id, d.id], [e.id]],
        ),
      ).toEqual({
        ok: false,
        error:
          "Four-ball teams must split the 4 selected players into 2 teams.",
      });
    });
  });

  describe("create Match racing a deleted course or player", () => {
    let removeFault: (() => Promise<void>) | undefined;
    afterEach(async () => {
      await removeFault?.();
      removeFault = undefined;
    });

    it("refuses a foreign-key violation, leaving no Match or Round", async () => {
      const c = await fixtures.course();
      const [a, b] = await players(2);
      removeFault = await failMatchWrites(c.course.id, "23503");

      expect(await create(a.id, c, "singles_match_play", [a.id, b.id])).toEqual(
        {
          ok: false,
          error: "Selected player or course does not exist.",
        },
      );
      expect(
        (await matches.getAllMatches()).filter(
          (m) => m.courseId === c.course.id,
        ),
      ).toEqual([]);
      expect(await getActiveRoundForPlayer(a.id)).toBeUndefined();
      expect(await getActiveRoundForPlayer(b.id)).toBeUndefined();
    });

    it("rethrows any other database error", async () => {
      const c = await fixtures.course();
      const [a, b] = await players(2);
      removeFault = await failMatchWrites(c.course.id, "23505");

      const error = await create(a.id, c, "singles_match_play", [
        a.id,
        b.id,
      ]).catch((e: unknown) => e);

      expect(pgCode(error)).toBe("23505");
    });
  });

  describe("delete Match", () => {
    it("refuses a Match that does not exist", async () => {
      const m = await fixtures.match(2);
      await matches.deleteMatch(m.creator.id, m.match.id);

      expect(await matches.deleteMatch(m.creator.id, m.match.id)).toEqual({
        ok: false,
        error: "Match not found.",
      });
    });

    it("refuses anyone but the creator or an admin", async () => {
      const m = await fixtures.match(2, { creatorPlays: false });

      expect(
        await matches.deleteMatch(m.players[0].player.id, m.match.id),
      ).toEqual({
        ok: false,
        error: "Only the match creator can edit this match.",
      });
      expect(await matchRow(m.match.id)).not.toBeNull();
    });

    it("deletes the Match and its Rounds", async () => {
      const m = await fixtures.match(2);

      expect(await matches.deleteMatch(m.creator.id, m.match.id)).toEqual({
        ok: true,
      });

      expect(await matchRow(m.match.id)).toBeNull();
      expect(await matchRounds(m.match.id)).toHaveLength(0);
    });
  });

  type Match = Awaited<ReturnType<typeof fixtures.match>>;

  async function emptySiblingMatch(m: Match, date: string) {
    const roster = await players(2);
    const created = await matches.createMatch(m.creator.id, {
      date,
      courseHandle: m.match.courseHandle,
      format: "singles_match_play",
      teeId: m.tee.id,
      playerIds: roster.map((p) => p.id),
      teamOnePlayerIds: [],
      teamTwoPlayerIds: [],
    });
    if (!created.ok) throw new Error(created.error);
    const id = required(created.id, "match id");
    for (const r of await matchRounds(id)) await deleteRound(r.playerId, r.id);
    return { id };
  }

  describe("by id", () => {
    it("is undefined for a missing Match", async () => {
      expect(await matches.getMatchById(2_000_000_000)).toBeUndefined();
    });

    it("carries the creator, course and Rounds", async () => {
      const m = await fixtures.match(2);
      await fixtures.match(2);

      const match = await matches.getMatchById(m.match.id);

      expect(match).toMatchObject({
        id: m.match.id,
        createdByPlayerId: m.creator.id,
        creatorLastName: m.creator.lastName,
        courseId: m.match.courseId,
      });
      expect(match?.rounds.map((round) => round.id).sort()).toEqual(
        m.players.map((p) => p.round.id).sort(),
      );
    });

    it("lists Team A then Team B, each with its own Rounds", async () => {
      const m = await fixtures.match(4, {
        format: "four_ball_match_play",
        teams: [
          [0, 2],
          [1, 3],
        ],
      });
      const [a, b, c, d] = m.players.map((p) => p.round.id);

      const match = await matches.getMatchById(m.match.id);

      expect(
        match?.teams.map((t) => ({
          name: t.name,
          rounds: t.rounds.map((r) => r.id).sort(),
        })),
      ).toEqual([
        { name: "Team A", rounds: [a, c].sort() },
        { name: "Team B", rounds: [b, d].sort() },
      ]);
    });

    it("lists a team whose Rounds were all deleted with no Rounds", async () => {
      const m = await fixtures.match(4, {
        format: "four_ball_match_play",
        teams: [
          [0, 2],
          [1, 3],
        ],
      });
      for (const i of [0, 2]) {
        const { player, round } = m.players[i];
        expect(await deleteRound(player.id, round.id)).toEqual({ ok: true });
      }

      const match = await matches.getMatchById(m.match.id);

      expect(
        match?.teams.map((t) => ({ name: t.name, rounds: t.rounds.length })),
      ).toEqual([
        { name: "Team A", rounds: 0 },
        { name: "Team B", rounds: 2 },
      ]);
    });
  });

  describe("lists", () => {
    it("lists every Match newest first, latest created first on a shared date, with its player count", async () => {
      const m = await fixtures.match(3);
      const later = await emptySiblingMatch(m, "2026-02-01");
      const sameDay = await emptySiblingMatch(m, "2026-02-01");

      const all = await matches.getAllMatches();

      expect(all.map(({ id, playerCount }) => ({ id, playerCount }))).toEqual([
        { id: sameDay.id, playerCount: 0 },
        { id: later.id, playerCount: 0 },
        { id: m.match.id, playerCount: 3 },
      ]);
    });
  });
});
