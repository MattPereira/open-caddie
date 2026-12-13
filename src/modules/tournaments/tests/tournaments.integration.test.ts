import { beforeEach, describe, expect, it } from "vitest";

import { required } from "@/lib/required";
import { getTournamentRounds } from "@/modules/rounds/server";
import * as tournaments from "@/modules/tournaments/server";
import { createFixtures } from "@/test/fixtures";

describe("Tournaments", () => {
  const fixtures = createFixtures();
  let admin: Awaited<ReturnType<typeof fixtures.player>>;

  async function fixture() {
    const club = await fixtures.club();
    const { course, tee } = await fixtures.course();
    return { club, course, tee };
  }

  async function stored(id: number) {
    return required(await tournaments.getTournamentById(id), "tournament");
  }

  async function create(
    f: Awaited<ReturnType<typeof fixture>>,
    input: { seasonId?: number; startNextSeason?: boolean; date?: string } = {},
  ) {
    const result = await tournaments.createTournament(admin.id, {
      clubHandle: f.club.handle,
      seasonId: input.seasonId ?? null,
      startNextSeason: input.startNextSeason ?? false,
      date: input.date ?? "2026-01-01",
      courseHandle: f.course.handle,
      teeId: f.tee.id,
    });
    if (!result.ok || result.id == null)
      throw new Error(result.ok ? "Missing Tournament id" : result.error);
    return stored(result.id);
  }

  async function tournamentRounds(id: number) {
    return (await getTournamentRounds(id)).rounds;
  }

  beforeEach(async () => {
    admin = await fixtures.player({ isPlatformAdmin: true });
  });

  it("reports a Tournament that doesn't exist on update", async () => {
    const f = await fixture();
    const tournament = await create(f);

    expect(
      await tournaments.updateTournament(admin.id, {
        id: 999_999,
        clubHandle: f.club.handle,
        seasonId: tournament.seasonId,
        date: "2026-02-02",
        courseHandle: f.course.handle,
        teeId: f.tee.id,
      }),
    ).toEqual({ ok: false, error: "Tournament not found." });
  });

  describe.each(["create", "update"] as const)("on %s, refuses", (write) => {
    type Fields = { clubHandle: string; courseHandle: string; teeId: number };

    async function attempt(fields: Partial<Fields>) {
      const f = await fixture();
      const tournament = await create(f);
      const values = {
        clubHandle: f.club.handle,
        courseHandle: f.course.handle,
        teeId: f.tee.id,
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
              id: tournament.id,
              seasonId: tournament.seasonId,
            });
      expect(await stored(tournament.id)).toEqual(tournament);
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
    const f = await fixture();
    const tournament = await create(f);
    const player = await fixtures.player();
    const notAdmin = {
      ok: false,
      error: "Only admins can manage Tournaments.",
    };

    expect(
      await tournaments.createTournament(player.id, {
        clubHandle: f.club.handle,
        seasonId: null,
        startNextSeason: false,
        date: "2026-01-01",
        courseHandle: f.course.handle,
        teeId: f.tee.id,
      }),
    ).toEqual(notAdmin);
    expect(
      await tournaments.updateTournament(player.id, {
        id: tournament.id,
        clubHandle: f.club.handle,
        seasonId: tournament.seasonId,
        date: "2020-01-01",
        courseHandle: f.course.handle,
        teeId: f.tee.id,
      }),
    ).toEqual(notAdmin);
    expect(
      await tournaments.deleteTournament(player.id, tournament.id),
    ).toEqual(notAdmin);
    expect(
      await tournaments.addPlayersToTournament(player.id, {
        tournamentId: tournament.id,
        playerIds: [player.id],
      }),
    ).toEqual({ ok: false, error: "Only admins can add players." });

    expect(await stored(tournament.id)).toEqual(tournament);
    expect(await tournamentRounds(tournament.id)).toEqual([]);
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

  function isoDaysFromToday(days: number) {
    const date = new Date();
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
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
      );

      expect(upcoming.map((row) => row.id)).toEqual([t.tournament.id]);
    });
  });
});
