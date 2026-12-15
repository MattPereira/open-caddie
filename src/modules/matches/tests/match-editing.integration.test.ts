import { afterEach, describe, expect, it } from "vitest";

import { pgCode } from "@/lib/pg-errors";
import { required } from "@/lib/required";
import * as matches from "@/modules/matches/server";
import { deleteRound } from "@/modules/rounds/server";
import { failMatchWrites } from "@/test/db/faults";
import { createFixtures } from "@/test/fixtures";
import { withMatchFixtures } from "./match-fixtures";

describe("Match editing", () => {
  const fixtures = withMatchFixtures(createFixtures());
  const { players, create, matchRounds, matchRow, teams } = fixtures;

  function updateInput(
    m: Awaited<ReturnType<typeof fixtures.match>>,
    courseHandle: string,
    teeId: number,
    overrides: Partial<Parameters<typeof matches.updateMatch>[1]> = {},
  ) {
    return {
      id: m.match.id,
      date: "2026-01-01",
      courseHandle,
      format: m.match.format,
      teeId,
      playerIds: m.players.map((p) => p.player.id),
      teamOnePlayerIds: [],
      teamTwoPlayerIds: [],
      teamOneRoundIds: [],
      teamTwoRoundIds: [],
      ...overrides,
    };
  }

  describe("update Match", () => {
    it("lets only the creator or an admin edit", async () => {
      const m = await fixtures.match(2, { creatorPlays: false });
      const [round] = await matchRounds(m.match.id);
      const input = updateInput(m, m.match.courseHandle, round.teeId, {
        date: "2026-02-01",
      });

      expect(await matches.updateMatch(m.players[0].player.id, input)).toEqual({
        ok: false,
        error: "Only the match creator can edit this match.",
      });
      expect((await matchRow(m.match.id))?.date).toEqual(m.match.date);

      expect(await matches.updateMatch(m.creator.id, input)).toEqual({
        ok: true,
      });
      const admin = await fixtures.player({ isPlatformAdmin: true });
      expect(
        await matches.updateMatch(admin.id, { ...input, date: "2026-03-01" }),
      ).toEqual({ ok: true });
      expect((await matchRow(m.match.id))?.date).toEqual(
        new Date("2026-03-01T00:00:00.000Z"),
      );
    });

    it("refuses more Rounds than Singles or Three-Ball allows", async () => {
      const m = await fixtures.match(4);
      const [round] = await matchRounds(m.match.id);

      expect(
        await matches.updateMatch(
          m.creator.id,
          updateInput(m, m.match.courseHandle, round.teeId, {
            format: "three_ball_match_play",
          }),
        ),
      ).toEqual({
        ok: false,
        error: "Three-ball match play requires 3 or fewer player rounds.",
      });
      expect(
        await matches.updateMatch(
          m.creator.id,
          updateInput(m, m.match.courseHandle, round.teeId, {
            format: "singles_match_play",
          }),
        ),
      ).toEqual({
        ok: false,
        error: "Singles match play requires 2 or fewer player rounds.",
      });
      expect((await matchRow(m.match.id))?.format).toBe(m.match.format);
    });

    it("reassigns Four-Ball teams by Round", async () => {
      const c = await fixtures.course();
      const [a, b, d, e] = await players(4);
      const created = await create(
        a.id,
        c,
        "four_ball_match_play",
        [a.id, b.id, d.id, e.id],
        [
          [a.id, b.id],
          [d.id, e.id],
        ],
      );
      if (!created.ok || created.id == null) throw new Error("not created");
      const roundIdByPlayer = new Map(
        (await matchRounds(created.id)).map((r) => [r.playerId, r.id]),
      );

      const result = await matches.updateMatch(a.id, {
        id: created.id,
        date: "2026-01-01",
        courseHandle: c.course.handle,
        format: "four_ball_match_play",
        teeId: c.tee.id,
        playerIds: [a.id, b.id, d.id, e.id],
        teamOnePlayerIds: [],
        teamTwoPlayerIds: [],
        teamOneRoundIds: [
          required(roundIdByPlayer.get(a.id), "a Round"),
          required(roundIdByPlayer.get(e.id), "e Round"),
        ],
        teamTwoRoundIds: [
          required(roundIdByPlayer.get(b.id), "b Round"),
          required(roundIdByPlayer.get(d.id), "d Round"),
        ],
      });

      expect(result).toEqual({ ok: true });
      expect(await teams(created.id)).toEqual({
        "Team A": [a.id, e.id].sort(),
        "Team B": [b.id, d.id].sort(),
      });
    });

    it("refills a short Four-Ball roster with Rounds for the missing players", async () => {
      const m = await fixtures.match(3);
      const [round] = await matchRounds(m.match.id);
      const fourth = await fixtures.player();
      const [a, b, d] = m.players.map((p) => p.player.id);

      const result = await matches.updateMatch(
        m.creator.id,
        updateInput(m, m.match.courseHandle, round.teeId, {
          format: "four_ball_match_play",
          playerIds: [a, b, d, fourth.id],
          teamOnePlayerIds: [a, fourth.id],
          teamTwoPlayerIds: [b, d],
        }),
      );

      expect(result).toEqual({ ok: true });
      const rounds = await matchRounds(m.match.id);
      expect(rounds).toHaveLength(4);
      expect(rounds.find((r) => r.playerId === fourth.id)?.teeId).toBe(
        round.teeId,
      );
      expect(await teams(m.match.id)).toEqual({
        "Team A": [a, fourth.id].sort(),
        "Team B": [b, d].sort(),
      });
    });

    it("refills a Four-Ball roster on a course change, every Round on the new course and tee", async () => {
      const m = await fixtures.match(3);
      const next = await fixtures.course();
      const fourth = await fixtures.player();
      const [a, b, d] = m.players.map((p) => p.player.id);

      const result = await matches.updateMatch(
        m.creator.id,
        updateInput(m, next.course.handle, next.tee.id, {
          format: "four_ball_match_play",
          playerIds: [a, b, d, fourth.id],
          teamOnePlayerIds: [a, fourth.id],
          teamTwoPlayerIds: [b, d],
        }),
      );

      expect(result).toEqual({ ok: true });
      const rounds = await matchRounds(m.match.id);
      expect(rounds).toHaveLength(4);
      for (const round of rounds) {
        expect(round).toMatchObject({
          courseId: next.course.id,
          teeId: next.tee.id,
        });
      }
      expect(await teams(m.match.id)).toEqual({
        "Team A": [a, fourth.id].sort(),
        "Team B": [b, d].sort(),
      });
    });

    it("refuses a refill that drops a current player", async () => {
      const m = await fixtures.match(3);
      const [round] = await matchRounds(m.match.id);
      const [x, y] = await players(2);
      const [a, b] = m.players.map((p) => p.player.id);

      expect(
        await matches.updateMatch(
          m.creator.id,
          updateInput(m, m.match.courseHandle, round.teeId, {
            format: "four_ball_match_play",
            playerIds: [a, b, x.id, y.id],
            teamOnePlayerIds: [a, x.id],
            teamTwoPlayerIds: [b, y.id],
          }),
        ),
      ).toEqual({
        ok: false,
        error: "Four-ball match play requires 4 rounds split into 2 teams.",
      });
      expect(await matchRounds(m.match.id)).toHaveLength(3);
    });

    it("drops Four-Ball teams when the format changes away", async () => {
      const c = await fixtures.course();
      const [a, b, d, e] = await players(4);
      const created = await create(
        a.id,
        c,
        "four_ball_match_play",
        [a.id, b.id, d.id, e.id],
        [
          [a.id, b.id],
          [d.id, e.id],
        ],
      );
      if (!created.ok || created.id == null) throw new Error("not created");
      const eRound = required(
        (await matchRounds(created.id)).find((r) => r.playerId === e.id),
        "e Round",
      );
      expect(await deleteRound(e.id, eRound.id)).toEqual({ ok: true });

      const result = await matches.updateMatch(a.id, {
        id: created.id,
        date: "2026-01-01",
        courseHandle: c.course.handle,
        format: "three_ball_match_play",
        teeId: c.tee.id,
        playerIds: [a.id, b.id, d.id],
        teamOnePlayerIds: [],
        teamTwoPlayerIds: [],
        teamOneRoundIds: [],
        teamTwoRoundIds: [],
      });

      expect(result).toEqual({ ok: true });
      expect(await teams(created.id)).toEqual({});
      expect((await matchRow(created.id))?.format).toBe(
        "three_ball_match_play",
      );
    });

    it("refuses a course change once a Round has scores, changing nothing", async () => {
      const m = await fixtures.match(2);
      await fixtures.scores(m.players[0].round.id, [{ hole: 1, strokes: 4 }]);
      const next = await fixtures.course();

      const result = await matches.updateMatch(
        m.creator.id,
        updateInput(m, next.course.handle, next.tee.id),
      );

      expect(result).toMatchObject({ ok: false });
      expect(!result.ok && result.error).toMatch(/Can't change the course/);
      expect((await matchRow(m.match.id))?.courseId).toBe(m.match.courseId);
    });

    it("refuses a course that does not exist", async () => {
      const m = await fixtures.match(2);
      const [round] = await matchRounds(m.match.id);

      expect(
        await matches.updateMatch(
          m.creator.id,
          updateInput(m, `missing-${crypto.randomUUID()}`, round.teeId),
        ),
      ).toEqual({ ok: false, error: "Selected course does not exist." });
    });

    describe("racing a deleted course", () => {
      let removeFault: (() => Promise<void>) | undefined;
      afterEach(async () => {
        await removeFault?.();
        removeFault = undefined;
      });

      it("refuses a foreign-key violation, leaving the Match unchanged", async () => {
        const m = await fixtures.match(2);
        const [round] = await matchRounds(m.match.id);
        const before = await matchRow(m.match.id);
        removeFault = await failMatchWrites(m.match.courseId, "23503");

        expect(
          await matches.updateMatch(
            m.creator.id,
            updateInput(m, m.match.courseHandle, round.teeId, {
              date: "2026-02-01",
            }),
          ),
        ).toEqual({ ok: false, error: "Selected course does not exist." });
        expect(await matchRow(m.match.id)).toEqual(before);
      });

      it("rethrows any other database error", async () => {
        const m = await fixtures.match(2);
        const [round] = await matchRounds(m.match.id);
        removeFault = await failMatchWrites(m.match.courseId, "23505");

        const error = await matches
          .updateMatch(
            m.creator.id,
            updateInput(m, m.match.courseHandle, round.teeId, {
              date: "2026-02-01",
            }),
          )
          .catch((e: unknown) => e);

        expect(pgCode(error)).toBe("23505");
      });
    });

    it("refuses a course change onto another course's tee", async () => {
      const m = await fixtures.match(2);
      const next = await fixtures.course();
      const other = await fixtures.course();

      expect(
        await matches.updateMatch(
          m.creator.id,
          updateInput(m, next.course.handle, other.tee.id),
        ),
      ).toEqual({
        ok: false,
        error: "Selected tee does not belong to this course.",
      });
      expect((await matchRow(m.match.id))?.courseId).toBe(m.match.courseId);
    });

    describe("refuses a Four-Ball refill", () => {
      async function refill(
        overrides: (
          m: Awaited<ReturnType<typeof fixtures.match>>,
        ) => Promise<{ teeId: number; fourthId: string }>,
      ) {
        const m = await fixtures.match(3);
        const { teeId, fourthId } = await overrides(m);
        const [a, b, d] = m.players.map((p) => p.player.id);
        const result = await matches.updateMatch(
          m.creator.id,
          updateInput(m, m.match.courseHandle, teeId, {
            format: "four_ball_match_play",
            playerIds: [a, b, d, fourthId],
            teamOnePlayerIds: [a, fourthId],
            teamTwoPlayerIds: [b, d],
          }),
        );
        return { result, rounds: await matchRounds(m.match.id) };
      }

      it("onto another course's tee", async () => {
        const { result, rounds } = await refill(async () => ({
          teeId: (await fixtures.course()).tee.id,
          fourthId: (await fixtures.player()).id,
        }));

        expect(result).toEqual({
          ok: false,
          error: "Selected tee does not belong to this course.",
        });
        expect(rounds).toHaveLength(3);
      });

      it("with a player who no longer exists", async () => {
        const { result, rounds } = await refill(async (m) => ({
          teeId: (await matchRounds(m.match.id))[0].teeId,
          fourthId: crypto.randomUUID(),
        }));

        expect(result).toEqual({
          ok: false,
          error: "One or more selected players no longer exist.",
        });
        expect(rounds).toHaveLength(3);
      });

      it.each([
        ["5 player ids", ["a", "b", "d", "x", "x"], ["a", "x"], ["b", "d"]],
        ["3 on team one", ["a", "b", "d", "x"], ["a", "b", "x"], ["d", "d"]],
        ["3 on team two", ["a", "b", "d", "x"], ["d", "d"], ["a", "b", "x"]],
        [
          "a player on both teams",
          ["a", "b", "d", "x"],
          ["a", "b"],
          ["a", "x"],
        ],
        [
          "a team player off the roster",
          ["a", "b", "d", "x"],
          ["a", "b"],
          ["d", "y"],
        ],
      ] as const)("with %s", async (_, roster, teamOne, teamTwo) => {
        const m = await fixtures.match(3);
        const [round] = await matchRounds(m.match.id);
        const [x, y] = await players(2);
        const ids: Record<string, string> = {
          a: m.players[0].player.id,
          b: m.players[1].player.id,
          d: m.players[2].player.id,
          x: x.id,
          y: y.id,
        };
        const toIds = (keys: readonly string[]) => keys.map((key) => ids[key]);

        const result = await matches.updateMatch(
          m.creator.id,
          updateInput(m, m.match.courseHandle, round.teeId, {
            format: "four_ball_match_play",
            playerIds: toIds(roster),
            teamOnePlayerIds: toIds(teamOne),
            teamTwoPlayerIds: toIds(teamTwo),
          }),
        );

        expect(result).toEqual({
          ok: false,
          error: "Four-ball match play requires 4 rounds split into 2 teams.",
        });
        expect(await matchRounds(m.match.id)).toHaveLength(3);
        expect(await teams(m.match.id)).toEqual({});
      });
    });

    it.each([
      ["a Round on both teams, 3 and 2", [0, 1, 2], [2, 3]],
      ["a Round on both teams, 2 and 3", [0, 1], [2, 3, 0]],
      ["the same Round twice", [0, 0], [1, 2]],
      ["a Round from another Match", [0, 1], [2, "foreign"]],
    ] as const)(
      "refuses Four-Ball teams with %s",
      async (_, teamOne, teamTwo) => {
        const m = await fixtures.match(4);
        const rounds = await matchRounds(m.match.id);
        const foreign = (await fixtures.match(2)).players[0].round.id;
        const teamsBefore = await teams(m.match.id);
        const roundId = (i: number | "foreign") =>
          i === "foreign" ? foreign : rounds[i].id;

        const result = await matches.updateMatch(
          m.creator.id,
          updateInput(m, m.match.courseHandle, rounds[0].teeId, {
            format: "four_ball_match_play",
            teamOneRoundIds: teamOne.map(roundId),
            teamTwoRoundIds: teamTwo.map(roundId),
          }),
        );

        expect(result).toEqual({
          ok: false,
          error: "Four-ball match play requires 4 rounds split into 2 teams.",
        });
        expect(await teams(m.match.id)).toEqual(teamsBefore);
        expect((await matchRow(m.match.id))?.format).toBe(m.match.format);
      },
    );
  });
});
