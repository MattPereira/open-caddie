import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { parseDateOnly, startOfTodayIn, toIsoDate } from "@/lib/dates";
import { required } from "@/lib/required";
import { getTournamentRounds } from "@/modules/rounds/server";
import * as seasons from "@/modules/seasons/server";
import * as tournaments from "@/modules/tournaments/server";
import { holdTransaction, waitForLockWaits } from "@/test/db/locks";
import { createFixtures } from "@/test/fixtures";

describe("Tournaments", () => {
  const fixtures = createFixtures();
  let admin: Awaited<ReturnType<typeof fixtures.player>>;

  async function stored(id: number) {
    return required(await tournaments.getTournamentById(id), "tournament");
  }

  async function tournamentRounds(id: number) {
    return (await getTournamentRounds(id)).rounds;
  }

  beforeEach(async () => {
    admin = await fixtures.player({ isPlatformAdmin: true });
  });

  it("reports a Tournament that doesn't exist on update", async () => {
    const t = await fixtures.tournament();

    expect(
      await tournaments.updateTournament(admin.id, {
        id: 999_999,
        clubHandle: t.club.handle,
        seasonId: t.tournament.seasonId,
        date: "2026-02-02",
        courseHandle: t.course.handle,
        teeId: t.tee.id,
      }),
    ).toEqual({ ok: false, error: "Tournament not found." });
  });

  describe.each(["create", "update"] as const)("on %s, refuses", (write) => {
    type Fields = { clubHandle: string; courseHandle: string; teeId: number };

    async function attempt(fields: Partial<Fields>) {
      const t = await fixtures.tournament();
      const before = await stored(t.tournament.id);
      const values = {
        clubHandle: t.club.handle,
        courseHandle: t.course.handle,
        teeId: t.tee.id,
        date: "2026-03-03",
        ...fields,
      };
      const result =
        write === "create"
          ? await tournaments.createTournament(admin.id, {
              ...values,
              seasonId: null,
              startNextSeason: false,
            })
          : await tournaments.updateTournament(admin.id, {
              ...values,
              id: t.tournament.id,
              seasonId: t.tournament.seasonId,
            });
      expect(await stored(t.tournament.id)).toEqual(before);
      return result;
    }

    const missing = {
      ok: false,
      error: "Selected club or course does not exist.",
    };

    it("a club that does not exist", async () => {
      expect(await attempt({ clubHandle: "no-such-club" })).toEqual(missing);
    });

    it("a course that does not exist", async () => {
      expect(await attempt({ courseHandle: "no-such-course" })).toEqual(
        missing,
      );
    });

    it("another course's tee", async () => {
      const other = await fixtures.course();

      expect(await attempt({ teeId: other.tee.id })).toEqual({
        ok: false,
        error: "Selected tee does not belong to this course.",
      });
    });
  });

  it("refuses every Tournament write from a non-admin", async () => {
    const t = await fixtures.tournament();
    const before = await stored(t.tournament.id);
    const player = await fixtures.player();
    const notAdmin = {
      ok: false,
      error: "Only admins can manage Tournaments.",
    };

    expect(
      await tournaments.createTournament(player.id, {
        clubHandle: t.club.handle,
        seasonId: null,
        startNextSeason: false,
        date: "2026-01-01",
        courseHandle: t.course.handle,
        teeId: t.tee.id,
      }),
    ).toEqual(notAdmin);
    expect(
      await tournaments.updateTournament(player.id, {
        id: t.tournament.id,
        clubHandle: t.club.handle,
        seasonId: t.tournament.seasonId,
        date: "2020-01-01",
        courseHandle: t.course.handle,
        teeId: t.tee.id,
      }),
    ).toEqual(notAdmin);
    expect(
      await tournaments.deleteTournament(player.id, t.tournament.id),
    ).toEqual(notAdmin);
    expect(
      await tournaments.addPlayersToTournament(player.id, {
        tournamentId: t.tournament.id,
        playerIds: [player.id],
      }),
    ).toEqual({ ok: false, error: "Only admins can add players." });

    expect(await stored(t.tournament.id)).toEqual(before);
    expect(await tournamentRounds(t.tournament.id)).toEqual([]);
  });

  it("reports a course deleted mid-create as missing and starts no Season", async () => {
    const t = await fixtures.tournament();
    const doomed = await fixtures.course();
    const uncommittedCourseDelete = await holdTransaction((tx) =>
      tx.execute(sql`delete from courses where id = ${doomed.course.id}`),
    );
    let create: ReturnType<typeof tournaments.createTournament> | undefined;
    try {
      create = tournaments.createTournament(admin.id, {
        clubHandle: t.club.handle,
        seasonId: null,
        startNextSeason: true,
        date: "2026-05-05",
        courseHandle: doomed.course.handle,
        teeId: doomed.tee.id,
      });
      await waitForLockWaits("tournaments", 1);
    } finally {
      uncommittedCourseDelete.release();
      await uncommittedCourseDelete.done;
    }

    expect(await create).toEqual({
      ok: false,
      error: "Selected club or course does not exist.",
    });
    const next = await fixtures.tournament({ club: t.club });
    expect(next.tournament.seasonId).toBe(t.tournament.seasonId);
  });

  describe("update refuses a locked course", () => {
    type TournamentFixture = Awaited<ReturnType<typeof fixtures.tournament>>;

    async function update(
      t: TournamentFixture,
      next: { courseHandle?: string; teeId?: number; date?: string },
    ) {
      return tournaments.updateTournament(admin.id, {
        id: t.tournament.id,
        clubHandle: t.club.handle,
        seasonId: required(t.tournament.seasonId, "season"),
        date: next.date ?? "2026-01-01",
        courseHandle: next.courseHandle ?? t.course.handle,
        teeId: next.teeId ?? t.tee.id,
      });
    }

    it("refuses a course change while a Round has scores, naming the player and changing nothing", async () => {
      const t = await fixtures.tournament();
      const scored = await fixtures.tournamentPlayer(t);
      await fixtures.tournamentPlayer(t);
      await fixtures.scores(scored.round.id, [{ hole: 1, strokes: 5 }]);
      const next = await fixtures.course();

      expect(
        await update(t, {
          courseHandle: next.course.handle,
          teeId: next.tee.id,
          date: "2026-04-04",
        }),
      ).toEqual({
        ok: false,
        error: `Can't change the course: Player ${scored.player.lastName} already has scores or Greenies.`,
      });

      expect(await stored(t.tournament.id)).toMatchObject(t.tournament);
      for (const round of await tournamentRounds(t.tournament.id)) {
        expect(round).toMatchObject({
          courseId: t.course.id,
          teeId: t.tee.id,
          date: t.tournament.date,
        });
      }
    });
  });

  describe("delete", () => {
    it("refuses while the Tournament has Rounds", async () => {
      const t = await fixtures.tournament();
      await fixtures.tournamentPlayer(t);

      expect(
        await tournaments.deleteTournament(admin.id, t.tournament.id),
      ).toEqual({
        ok: false,
        error: "Cannot delete: tournament has 1 round(s).",
      });
      expect(
        await tournaments.getTournamentById(t.tournament.id),
      ).toBeDefined();
    });

    it("deletes a Tournament without Rounds", async () => {
      const t = await fixtures.tournament();

      expect(
        await tournaments.deleteTournament(admin.id, t.tournament.id),
      ).toEqual({ ok: true });
      expect(
        await tournaments.getTournamentById(t.tournament.id),
      ).toBeUndefined();
    });
  });

  type Tournament = Awaited<ReturnType<typeof fixtures.tournament>>;

  async function sibling(t: Tournament, date: string) {
    return fixtures.tournament({
      club: t.club,
      seasonId: t.tournament.seasonId,
      date,
    });
  }

  const TODAY = parseDateOnly("2030-06-15");

  function isoDaysFromToday(days: number) {
    const date = new Date(TODAY);
    date.setUTCDate(date.getUTCDate() + days);
    return toIsoDate(date);
  }

  describe("by id", () => {
    it("is undefined for a missing Tournament", async () => {
      expect(
        await tournaments.getTournamentById(2_000_000_000),
      ).toBeUndefined();
    });

    it("carries the Club, Season and course, with its Rounds", async () => {
      const t = await fixtures.tournament();
      const a = await fixtures.tournamentPlayer(t);
      const b = await fixtures.tournamentPlayer(t);

      const tournament = await tournaments.getTournamentById(t.tournament.id);

      expect(tournament).toMatchObject({
        id: t.tournament.id,
        season: 1,
        seasonId: t.tournament.seasonId,
        courseId: t.course.id,
        courseHandle: t.course.handle,
        teeId: t.tee.id,
      });
      expect(tournament?.rounds.map((round) => round.id).sort()).toEqual(
        [a.round.id, b.round.id].sort(),
      );
    });

    it("keeps Guest Rounds and marks them, for the Leaderboard and Ranking", async () => {
      const t = await fixtures.tournament();
      const member = await fixtures.tournamentPlayer(t);
      const guest = await fixtures.tournamentPlayer(t);
      await fixtures.clubMember(t.club.id, member.player.id);
      await fixtures.clubMember((await fixtures.club()).id, guest.player.id);

      const tournament = await stored(t.tournament.id);

      expect(
        Object.fromEntries(
          tournament.rounds.map((round) => [round.id, round.isGuest]),
        ),
      ).toEqual({ [member.round.id]: false, [guest.round.id]: true });
    });

    it("lists every Round's Greenies by hole, closest first", async () => {
      const t = await fixtures.tournament();
      const a = await fixtures.tournamentPlayer(t);
      const b = await fixtures.tournamentPlayer(t);
      await fixtures.scores(a.round.id, [
        { hole: 3, strokes: 3 },
        { hole: 7, strokes: 3 },
      ]);
      await fixtures.scores(b.round.id, [{ hole: 3, strokes: 3 }]);
      await fixtures.greenie(a.round.id, 7, { feet: 3, inches: 0 });
      await fixtures.greenie(a.round.id, 3, { feet: 12, inches: 6 });
      await fixtures.greenie(b.round.id, 3, { feet: 4, inches: 2 });

      const tournament = await tournaments.getTournamentById(t.tournament.id);

      expect(tournament?.greenies).toMatchObject([
        { hole: 3, feet: 4, inches: 2 },
        { hole: 3, feet: 12, inches: 6 },
        { hole: 7, feet: 3, inches: 0 },
      ]);
    });
  });

  describe("lists", () => {
    it("lists every Tournament newest first, latest created first on a shared date, with its player count", async () => {
      const t = await fixtures.tournament();
      await fixtures.tournamentPlayer(t);
      await fixtures.tournamentPlayer(t);
      const later = await sibling(t, "2026-02-01");
      const sameDay = await sibling(t, "2026-02-01");
      const otherClub = await fixtures.tournament();

      const all = await tournaments.getAllTournaments();

      expect(all.map(({ id, playerCount }) => ({ id, playerCount }))).toEqual([
        { id: sameDay.tournament.id, playerCount: 0 },
        { id: later.tournament.id, playerCount: 0 },
        { id: otherClub.tournament.id, playerCount: 0 },
        { id: t.tournament.id, playerCount: 2 },
      ]);
    });
  });

  describe("upcoming for a player", () => {
    it("lists today's and later Tournaments of the player's Clubs, soonest first", async () => {
      const t = await fixtures.tournament();
      const player = await fixtures.player();
      await fixtures.clubMember(t.club.id, player.id);
      await sibling(t, isoDaysFromToday(-1));
      const today = await sibling(t, isoDaysFromToday(0));
      const soon = await sibling(t, isoDaysFromToday(7));
      const elsewhere = await fixtures.tournament();
      await sibling(elsewhere, isoDaysFromToday(3));

      const upcoming = await tournaments.getUpcomingTournamentsForPlayer(
        player.id,
        TODAY,
      );

      expect(upcoming.map((row) => row.id)).toEqual([
        today.tournament.id,
        soon.tournament.id,
      ]);
    });

    it("lists a Guest the upcoming Tournaments a Platform Admin added them to, and none of that Club's others", async () => {
      const t = await fixtures.tournament({ date: isoDaysFromToday(7) });
      const guest = await fixtures.player();
      await fixtures.tournamentPlayer(t, guest);
      const past = await sibling(t, isoDaysFromToday(-1));
      await fixtures.tournamentPlayer(past, guest);
      await sibling(t, isoDaysFromToday(3));

      const upcoming = await tournaments.getUpcomingTournamentsForPlayer(
        guest.id,
        TODAY,
      );

      expect(upcoming.map((row) => row.id)).toEqual([t.tournament.id]);
    });

    it("lists a Club Member's Tournament once when they also have a Round in it", async () => {
      const t = await fixtures.tournament({ date: isoDaysFromToday(7) });
      const player = await fixtures.player();
      await fixtures.clubMember(t.club.id, player.id);
      await fixtures.tournamentPlayer(t, player);

      const upcoming = await tournaments.getUpcomingTournamentsForPlayer(
        player.id,
        TODAY,
      );

      expect(upcoming.map((row) => row.id)).toEqual([t.tournament.id]);
    });

    async function upcomingIn(timeZone: string, now: string) {
      const t = await fixtures.tournament({ date: "2030-06-15" });
      const player = await fixtures.player();
      await fixtures.clubMember(t.club.id, player.id);
      const next = await sibling(t, "2030-06-16");

      const upcoming = await tournaments.getUpcomingTournamentsForPlayer(
        player.id,
        startOfTodayIn(timeZone, new Date(now)),
      );

      return { t, next, ids: upcoming.map((row) => row.id) };
    }

    it("still lists today's Tournament to a Player west of UTC just before their midnight", async () => {
      const { t, next, ids } = await upcomingIn(
        "America/Los_Angeles",
        "2030-06-16T06:30:00Z",
      );

      expect(ids).toEqual([t.tournament.id, next.tournament.id]);
    });

    it("no longer lists yesterday's Tournament to a Player east of UTC just after their midnight", async () => {
      const { next, ids } = await upcomingIn(
        "Australia/Sydney",
        "2030-06-15T14:30:00Z",
      );

      expect(ids).toEqual([next.tournament.id]);
    });
  });

  describe("Seasons", () => {
    it("creates Season 1 for a Club's first Tournament", async () => {
      const t = await fixtures.tournament();
      const tournament = await stored(t.tournament.id);

      expect(await seasons.getClubSeasons(t.club.id)).toEqual([{ season: 1 }]);
      expect(tournament).toMatchObject({ clubId: t.club.id, season: 1 });
      expect(await tournaments.getAllTournaments()).toContainEqual(
        expect.objectContaining({
          id: tournament.id,
          clubId: t.club.id,
          season: 1,
        }),
      );
    });

    it("starts the next Season with its Tournament", async () => {
      const first = await fixtures.tournament();
      const next = await fixtures.tournament({
        club: first.club,
        startNextSeason: true,
        date: "2025-01-01",
      });

      expect(await seasons.getClubSeasons(first.club.id)).toEqual([
        { season: 2 },
        { season: 1 },
      ]);
      expect((await stored(next.tournament.id)).season).toBe(2);
    });

    it("reassigns a Tournament through its Season regardless of date", async () => {
      const first = await fixtures.tournament({ date: "2030-01-01" });
      const second = await fixtures.tournament({
        club: first.club,
        startNextSeason: true,
        date: "2020-01-01",
      });

      const update = await tournaments.updateTournament(admin.id, {
        id: second.tournament.id,
        clubHandle: first.club.handle,
        seasonId: first.tournament.seasonId,
        date: "2010-01-01",
        courseHandle: second.course.handle,
        teeId: second.tee.id,
      });

      expect(update.ok).toBe(true);
      expect(await stored(second.tournament.id)).toMatchObject({
        seasonId: first.tournament.seasonId,
        clubId: first.club.id,
        season: 1,
      });
    });

    it("defaults a new Tournament to the Club's Current Season", async () => {
      const first = await fixtures.tournament();
      const highest = await fixtures.tournament({
        club: first.club,
        startNextSeason: true,
      });

      const t = await fixtures.tournament({ club: first.club });

      expect(t.tournament.seasonId).toBe(highest.tournament.seasonId);
    });

    it("refuses a Season from another Club on create and update, changing nothing", async () => {
      const t = await fixtures.tournament();
      const other = await fixtures.tournament();
      const before = await stored(t.tournament.id);
      const otherSeason = {
        clubHandle: t.club.handle,
        seasonId: other.tournament.seasonId,
        date: "2026-01-01",
        courseHandle: t.course.handle,
        teeId: t.tee.id,
      };
      const refused = {
        ok: false,
        error: "Selected Season does not belong to this Club.",
      };

      expect(
        await tournaments.createTournament(admin.id, {
          ...otherSeason,
          startNextSeason: false,
        }),
      ).toEqual(refused);
      expect(
        await tournaments.updateTournament(admin.id, {
          ...otherSeason,
          id: t.tournament.id,
        }),
      ).toEqual(refused);
      expect(await stored(t.tournament.id)).toEqual(before);
    });
  });
});
