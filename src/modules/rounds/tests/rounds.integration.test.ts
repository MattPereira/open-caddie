import { describe, expect, it } from "vitest";

import { parseDateOnly, startOfTodayIn } from "@/lib/dates";
import { updateTournament } from "@/modules/tournaments/server";
import { holdTransaction, lockRow, waitForLockWaits } from "@/test/db/locks";
import { createFixtures } from "@/test/fixtures";
import * as rounds from "../server";

const UPCOMING_DATE = "2099-06-01";
const TODAY = parseDateOnly("2030-06-15");

describe("Rounds", () => {
  const fixtures = createFixtures();

  async function upcomingTournament(date = UPCOMING_DATE) {
    return fixtures.tournament({ date });
  }

  async function clubMemberOf(t: { club: { id: number } }) {
    const player = await fixtures.player();
    await fixtures.clubMember(t.club.id, player.id);
    return player;
  }

  async function roundRow(id: number) {
    return (await rounds.getRoundById(id)) ?? null;
  }

  describe("create Round", () => {
    it("creates a casual Round on the chosen tee", async () => {
      const { course, tee } = await fixtures.course();
      const player = await fixtures.player();

      const result = await rounds.createRound(
        player.id,
        {
          courseHandle: course.handle,
          date: "2026-03-04",
          tournamentId: null,
          teeId: tee.id,
        },
        TODAY,
      );

      if (!result.ok) throw new Error(result.error);
      expect(await roundRow(result.roundId)).toMatchObject({
        playerId: player.id,
        courseId: course.id,
        teeId: tee.id,
        kind: "casual",
        date: new Date("2026-03-04T00:00:00.000Z"),
      });
    });

    it("refuses a casual Round on a tee from another course", async () => {
      const { course } = await fixtures.course();
      const other = await fixtures.course();
      const player = await fixtures.player();

      expect(
        await rounds.createRound(
          player.id,
          {
            courseHandle: course.handle,
            date: "2026-03-04",
            tournamentId: null,
            teeId: other.tee.id,
          },
          TODAY,
        ),
      ).toEqual({
        ok: false,
        error: "Selected tees do not belong to this course.",
      });
    });

    it("refuses a casual Round on a course that doesn't exist", async () => {
      const { tee } = await fixtures.course();
      const player = await fixtures.player();

      expect(
        await rounds.createRound(
          player.id,
          {
            courseHandle: "no-such-course",
            date: "2026-03-04",
            tournamentId: null,
            teeId: tee.id,
          },
          TODAY,
        ),
      ).toEqual({ ok: false, error: "Course not found." });
    });

    it("refuses a casual Round without tees", async () => {
      const { course } = await fixtures.course();
      const player = await fixtures.player();

      expect(
        await rounds.createRound(
          player.id,
          {
            courseHandle: course.handle,
            date: "2026-03-04",
            tournamentId: null,
            teeId: null,
          },
          TODAY,
        ),
      ).toEqual({ ok: false, error: "Tees are required." });
    });

    it("lets a Club Member join an upcoming Tournament of their Club on its tee", async () => {
      const t = await upcomingTournament();
      const player = await clubMemberOf(t);

      const result = await rounds.createRound(
        player.id,
        {
          courseHandle: t.course.handle,
          date: "2026-01-01",
          tournamentId: t.tournament.id,
          teeId: null,
        },
        TODAY,
      );

      if (!result.ok) throw new Error(result.error);
      expect(await roundRow(result.roundId)).toMatchObject({
        playerId: player.id,
        tournamentId: t.tournament.id,
        courseId: t.course.id,
        teeId: t.tee.id,
      });
    });

    it("joins a Tournament on its date and course whatever the form says", async () => {
      const t = await upcomingTournament();
      const other = await fixtures.course();
      const player = await clubMemberOf(t);

      const result = await rounds.createRound(
        player.id,
        {
          courseHandle: other.course.handle,
          date: "2026-05-05",
          tournamentId: t.tournament.id,
          teeId: other.tee.id,
        },
        TODAY,
      );

      if (!result.ok) throw new Error(result.error);
      expect(await roundRow(result.roundId)).toMatchObject({
        courseId: t.course.id,
        teeId: t.tee.id,
        date: t.tournament.date,
      });
    });

    it("joins on the Tournament's new course when an edit of it is in flight", async () => {
      const t = await upcomingTournament();
      const next = await fixtures.course();
      const player = await clubMemberOf(t);
      const lock = await holdTransaction((tx) =>
        lockRow(tx, "tournaments", t.tournament.id),
      );
      let edit: ReturnType<typeof updateTournament> | undefined;
      let join: ReturnType<typeof rounds.createRound> | undefined;
      try {
        edit = updateTournament(await fixtures.admin(), {
          id: t.tournament.id,
          clubHandle: t.club.handle,
          seasonId: t.tournament.seasonId,
          date: UPCOMING_DATE,
          courseHandle: next.course.handle,
          teeId: next.tee.id,
        });
        await waitForLockWaits("tournaments", 1);
        join = rounds.createRound(
          player.id,
          {
            courseHandle: t.course.handle,
            date: "2026-01-01",
            tournamentId: t.tournament.id,
            teeId: null,
          },
          TODAY,
        );
        await waitForLockWaits("tournaments", 2);
      } finally {
        lock.release();
        await lock.done;
      }
      expect(await edit).toEqual({ ok: true });
      const result = await join;

      if (!result?.ok) throw new Error("join failed");
      expect(await roundRow(result.roundId)).toMatchObject({
        courseId: next.course.id,
        teeId: next.tee.id,
      });
    });

    it("lets a Club Member join a Tournament on its day", async () => {
      const t = await upcomingTournament("2030-06-15");
      const player = await clubMemberOf(t);

      const result = await rounds.createRound(
        player.id,
        {
          courseHandle: t.course.handle,
          date: UPCOMING_DATE,
          tournamentId: t.tournament.id,
          teeId: null,
        },
        TODAY,
      );

      if (!result.ok) throw new Error(result.error);
      expect(await roundRow(result.roundId)).toMatchObject({
        playerId: player.id,
        tournamentId: t.tournament.id,
      });
    });

    it("refuses a Player who isn't a Club Member of the Tournament's Club", async () => {
      const t = await upcomingTournament();
      const otherClub = await fixtures.club();
      const player = await fixtures.player();
      await fixtures.clubMember(otherClub.id, player.id);

      expect(
        await rounds.createRound(
          player.id,
          {
            courseHandle: t.course.handle,
            date: UPCOMING_DATE,
            tournamentId: t.tournament.id,
            teeId: null,
          },
          TODAY,
        ),
      ).toEqual({
        ok: false,
        error:
          "Only Club Members can join this Tournament. Ask a Platform Admin to add you.",
      });
      expect(await rounds.getTournamentRounds(t.tournament.id)).toMatchObject({
        rounds: [],
      });
    });

    it("refuses a Club Member joining a Tournament dated before today", async () => {
      const t = await fixtures.tournament({ date: "2030-06-14" });
      const player = await clubMemberOf(t);

      expect(
        await rounds.createRound(
          player.id,
          {
            courseHandle: t.course.handle,
            date: UPCOMING_DATE,
            tournamentId: t.tournament.id,
            teeId: null,
          },
          TODAY,
        ),
      ).toEqual({
        ok: false,
        error: "This Tournament has already been played.",
      });
      expect(await rounds.getTournamentRounds(t.tournament.id)).toMatchObject({
        rounds: [],
      });
    });

    async function joinIn(timeZone: string, now: string) {
      const t = await upcomingTournament("2030-06-15");
      const player = await clubMemberOf(t);
      const result = await rounds.createRound(
        player.id,
        {
          courseHandle: t.course.handle,
          date: UPCOMING_DATE,
          tournamentId: t.tournament.id,
          teeId: null,
        },
        startOfTodayIn(timeZone, new Date(now)),
      );
      return { t, result };
    }

    it("lets a Player west of UTC join today's Tournament just before their midnight", async () => {
      const { t, result } = await joinIn(
        "America/Los_Angeles",
        "2030-06-16T06:30:00Z",
      );

      if (!result.ok) throw new Error(result.error);
      expect(await roundRow(result.roundId)).toMatchObject({
        tournamentId: t.tournament.id,
      });
    });

    it("refuses a Player east of UTC who joins yesterday's Tournament just after their midnight", async () => {
      const { t, result } = await joinIn(
        "Australia/Sydney",
        "2030-06-15T14:30:00Z",
      );

      expect(result).toEqual({
        ok: false,
        error: "This Tournament has already been played.",
      });
      expect(await rounds.getTournamentRounds(t.tournament.id)).toMatchObject({
        rounds: [],
      });
    });

    it("refuses joining a Tournament twice", async () => {
      const t = await upcomingTournament();
      const player = await fixtures.tournamentPlayer(t, await clubMemberOf(t));

      expect(
        await rounds.createRound(
          player.player.id,
          {
            courseHandle: t.course.handle,
            date: "2026-01-01",
            tournamentId: t.tournament.id,
            teeId: null,
          },
          TODAY,
        ),
      ).toEqual({
        ok: false,
        error: "You already have a round for this tournament.",
      });
    });

    it("refuses joining a Tournament twice when both joins race", async () => {
      const t = await upcomingTournament();
      const player = await clubMemberOf(t);
      const first = await holdTransaction((tx) =>
        rounds.insertEventRounds(tx, { tournamentId: t.tournament.id }, [
          player.id,
        ]),
      );
      let second: ReturnType<typeof rounds.createRound> | undefined;
      try {
        second = rounds.createRound(
          player.id,
          {
            courseHandle: t.course.handle,
            date: UPCOMING_DATE,
            tournamentId: t.tournament.id,
            teeId: null,
          },
          TODAY,
        );
        await waitForLockWaits("rounds", 1);
      } finally {
        first.release();
        await first.done;
      }

      expect(await second).toEqual({
        ok: false,
        error: "You already have a round for this tournament.",
      });
    });

    it("tells a Guest a Platform Admin added that they already have a Round", async () => {
      const t = await upcomingTournament();
      const guest = await fixtures.tournamentPlayer(t);

      expect(
        await rounds.createRound(
          guest.player.id,
          {
            courseHandle: t.course.handle,
            date: UPCOMING_DATE,
            tournamentId: t.tournament.id,
            teeId: null,
          },
          TODAY,
        ),
      ).toEqual({
        ok: false,
        error: "You already have a round for this tournament.",
      });
    });

    it("reports a Tournament that doesn't exist", async () => {
      const player = await fixtures.player();
      const { course } = await fixtures.course();

      expect(
        await rounds.createRound(
          player.id,
          {
            courseHandle: course.handle,
            date: "2026-01-01",
            tournamentId: 999_999,
            teeId: null,
          },
          TODAY,
        ),
      ).toEqual({ ok: false, error: "Tournament not found." });
    });
  });

  describe("join Tournament", () => {
    it("enters a Club Member in their Club's Tournament with no form", async () => {
      const t = await upcomingTournament();
      const player = await clubMemberOf(t);

      const result = await rounds.joinTournament(
        player.id,
        t.tournament.id,
        TODAY,
      );

      if (!result.ok) throw new Error(result.error);
      expect(await roundRow(result.roundId)).toMatchObject({
        playerId: player.id,
        tournamentId: t.tournament.id,
        courseId: t.course.id,
        date: t.tournament.date,
      });
    });

    it("refuses a Player who isn't a Club Member", async () => {
      const t = await upcomingTournament();
      const player = await fixtures.player();

      expect(
        await rounds.joinTournament(player.id, t.tournament.id, TODAY),
      ).toEqual({
        ok: false,
        error:
          "Only Club Members can join this Tournament. Ask a Platform Admin to add you.",
      });
    });

    it("reports a Tournament that doesn't exist", async () => {
      const player = await fixtures.player();

      expect(await rounds.joinTournament(player.id, 999_999, TODAY)).toEqual({
        ok: false,
        error: "Tournament not found.",
      });
    });
  });

  describe("is Tournament joinable", () => {
    it("is open to a Club Member with no Round, up to and including the day", async () => {
      const upcoming = await upcomingTournament();
      const today = await upcomingTournament("2030-06-15");
      const member = await clubMemberOf(upcoming);
      await fixtures.clubMember(today.club.id, member.id);

      expect(
        await rounds.isTournamentJoinable(
          member.id,
          upcoming.tournament.id,
          TODAY,
        ),
      ).toBe(true);
      expect(
        await rounds.isTournamentJoinable(
          member.id,
          today.tournament.id,
          TODAY,
        ),
      ).toBe(true);
    });

    it("is closed once the Club Member has a Round in it", async () => {
      const t = await upcomingTournament();
      const member = await clubMemberOf(t);
      await rounds.joinTournament(member.id, t.tournament.id, TODAY);

      expect(
        await rounds.isTournamentJoinable(member.id, t.tournament.id, TODAY),
      ).toBe(false);
    });

    it("is closed after the Tournament's day", async () => {
      const t = await fixtures.tournament({ date: "2030-06-14" });
      const member = await clubMemberOf(t);

      expect(
        await rounds.isTournamentJoinable(member.id, t.tournament.id, TODAY),
      ).toBe(false);
    });

    it("is closed to a Player who isn't a Club Member", async () => {
      const t = await upcomingTournament();
      const player = await fixtures.player();

      expect(
        await rounds.isTournamentJoinable(player.id, t.tournament.id, TODAY),
      ).toBe(false);
    });

    it("is closed for a Tournament that doesn't exist", async () => {
      const player = await fixtures.player();

      expect(await rounds.isTournamentJoinable(player.id, 999_999, TODAY)).toBe(
        false,
      );
    });
  });

  describe("delete Round", () => {
    it("lets the Round's player delete it", async () => {
      const { players } = await fixtures.match(2);
      const [a] = players;

      expect(await rounds.deleteRound(a.player.id, a.round.id)).toEqual({
        ok: true,
      });

      expect(await roundRow(a.round.id)).toBeNull();
    });

    it("lets an admin delete someone else's Round", async () => {
      const t = await fixtures.tournament();
      const player = await fixtures.tournamentPlayer(t);
      const admin = await fixtures.player({ platformAdmin: true });

      expect(await rounds.deleteRound(admin.id, player.round.id)).toEqual({
        ok: true,
      });
      expect(await roundRow(player.round.id)).toBeNull();
    });

    it("gives a Scorer who can't manage the Round a distinct error and keeps it", async () => {
      const { players } = await fixtures.match(2);
      const [a, b] = players;

      expect(await rounds.deleteRound(b.player.id, a.round.id)).toMatchObject({
        ok: false,
        error: "You can't delete this Round.",
      });
      expect(await roundRow(a.round.id)).not.toBeNull();
    });

    it("waits for an edit of the Round's Match before deleting", async () => {
      const { match, players } = await fixtures.match(2);
      const [a] = players;
      const edit = await holdTransaction((tx) =>
        lockRow(tx, "matches", match.id),
      );

      const deletion = rounds.deleteRound(a.player.id, a.round.id);
      try {
        await waitForLockWaits("matches", 1);
        expect(await roundRow(a.round.id)).not.toBeNull();
      } finally {
        edit.release();
        await edit.done;
      }

      expect(await deletion).toEqual({ ok: true });
      expect(await roundRow(a.round.id)).toBeNull();
    });

    it("waits for an edit of the Round's Tournament before deleting", async () => {
      const t = await fixtures.tournament();
      const player = await fixtures.tournamentPlayer(t);
      const edit = await holdTransaction((tx) =>
        lockRow(tx, "tournaments", t.tournament.id),
      );

      const deletion = rounds.deleteRound(player.player.id, player.round.id);
      try {
        await waitForLockWaits("tournaments", 1);
        expect(await roundRow(player.round.id)).not.toBeNull();
      } finally {
        edit.release();
        await edit.done;
      }

      expect(await deletion).toEqual({ ok: true });
      expect(await roundRow(player.round.id)).toBeNull();
    });

    it("reports a Round that doesn't exist", async () => {
      const player = await fixtures.player();

      expect(await rounds.deleteRound(player.id, 2_147_483_000)).toMatchObject({
        ok: false,
        error: "Round not found.",
      });
    });

    it("reports not found to someone who can't score the Round", async () => {
      const t = await fixtures.tournament();
      const player = await fixtures.tournamentPlayer(t);
      const stranger = await fixtures.tournamentPlayer(t);

      expect(
        await rounds.deleteRound(stranger.player.id, player.round.id),
      ).toMatchObject({ ok: false, error: "Round not found." });
      expect(await roundRow(player.round.id)).not.toBeNull();
    });
  });
});
