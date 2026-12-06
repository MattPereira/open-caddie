import { beforeEach, describe, expect, it } from "vitest";

import { required } from "@/lib/required";
import * as clubs from "@/modules/clubs/server";
import { getTournamentRounds } from "@/modules/rounds/server";
import * as seasons from "@/modules/seasons/server";
import * as tournaments from "@/modules/tournaments/server";
import { createFixtures } from "@/test/fixtures";

describe("Tournament Season mutations", () => {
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

  it("creates Season 1 for a Club's first Tournament", async () => {
    const { club, course, tee } = await fixture();
    const f = { club, course, tee };
    const tournament = await create(f);
    expect(await seasons.getClubSeasonNumbers(club.id)).toEqual([1]);
    expect(tournament).toMatchObject({ clubId: club.id, season: 1 });
    expect(await tournaments.getAllTournaments()).toContainEqual(
      expect.objectContaining({
        id: tournament.id,
        clubId: club.id,
        season: 1,
      }),
    );
  });

  it("atomically starts the next Season with its Tournament", async () => {
    const { club, course, tee } = await fixture();
    const f = { club, course, tee };
    await create(f);
    const tournament = await create(f, {
      startNextSeason: true,
      date: "2025-01-01",
    });
    expect(await seasons.getClubSeasonNumbers(club.id)).toEqual([1, 2]);
    expect(tournament.season).toBe(2);
  });

  it("reassigns a Tournament through its Season regardless of date", async () => {
    const { club, course, tee } = await fixture();
    const f = { club, course, tee };
    const first = await create(f, { date: "2030-01-01" });
    const second = await create(f, {
      startNextSeason: true,
      date: "2020-01-01",
    });
    const seasonOne = { id: first.seasonId };
    const update = await tournaments.updateTournament(admin.id, {
      id: second.id,
      clubHandle: club.handle,
      seasonId: seasonOne.id,
      date: "2010-01-01",
      courseHandle: course.handle,
      teeId: tee.id,
    });
    expect(update.ok).toBe(true);
    expect(await stored(second.id)).toMatchObject({
      seasonId: seasonOne.id,
      clubId: club.id,
      season: 1,
    });
  });

  it("defaults a new Tournament to the Club's Current Season", async () => {
    const { club, course, tee } = await fixture();
    const f = { club, course, tee };
    await create(f);
    const highest = await create(f, { startNextSeason: true });
    expect(highest.season).toBe(2);

    const tournament = await create(f);
    expect(tournament.seasonId).toBe(highest.seasonId);
  });

  it("counts a Club's Tournaments through their Seasons", async () => {
    const { club, course, tee } = await fixture();
    const f = { club, course, tee };
    await create(f);
    await create(f, { startNextSeason: true });
    const clubRow = (await clubs.getAllClubsFull()).find(
      (row) => row.id === club.id,
    );
    expect(clubRow).toMatchObject({ tournamentsCount: 2 });
  });

  it("lists only non-empty Seasons and defaults standings to the newest non-empty Season", async () => {
    const { club, course, tee } = await fixture();
    const f = { club, course, tee };
    await create(f);
    const second = await create(f, { startNextSeason: true });
    expect(await tournaments.deleteTournament(admin.id, second.id)).toEqual({
      ok: true,
    });
    expect(await seasons.getClubSeasons(club.id)).toEqual([{ season: 1 }]);
    expect(
      (await seasons.getSeasonStandings({ clubId: club.id, season: 1 }))
        ?.tournaments,
    ).toHaveLength(1);
  });

  it("refuses a Season from another Club on create and update, changing nothing", async () => {
    const f = await fixture();
    const tournament = await create(f);
    const otherTournament = await create(await fixture());
    const otherSeason = {
      clubHandle: f.club.handle,
      seasonId: otherTournament.seasonId,
      date: "2026-01-01",
      courseHandle: f.course.handle,
      teeId: f.tee.id,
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
        id: tournament.id,
      }),
    ).toEqual(refused);
    expect(await stored(tournament.id)).toEqual(tournament);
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

  describe("add players", () => {
    it("gives each player a Round on the Tournament's course, tee and date", async () => {
      const t = await fixtures.tournament();
      const a = await fixtures.player();
      const b = await fixtures.player();

      expect(
        await tournaments.addPlayersToTournament(admin.id, {
          tournamentId: t.tournament.id,
          playerIds: [a.id, b.id],
        }),
      ).toEqual({ ok: true, added: 2 });

      const added = await tournamentRounds(t.tournament.id);
      expect(added.map((round) => round.playerId).sort()).toEqual(
        [a.id, b.id].sort(),
      );
      for (const round of added) {
        expect(round).toMatchObject({
          courseId: t.course.id,
          teeId: t.tee.id,
          date: t.tournament.date,
        });
      }
    });

    it("counts only players who were not already in the Tournament", async () => {
      const t = await fixtures.tournament();
      const existing = await fixtures.tournamentPlayer(t);
      const newcomer = await fixtures.player();

      expect(
        await tournaments.addPlayersToTournament(admin.id, {
          tournamentId: t.tournament.id,
          playerIds: [existing.player.id, newcomer.id],
        }),
      ).toEqual({ ok: true, added: 1 });
    });

    it("refuses a Tournament that does not exist", async () => {
      const player = await fixtures.player();

      expect(
        await tournaments.addPlayersToTournament(admin.id, {
          tournamentId: 999_999,
          playerIds: [player.id],
        }),
      ).toEqual({ ok: false, error: "Tournament not found." });
    });

    it("refuses a player who no longer exists and adds no one", async () => {
      const t = await fixtures.tournament();
      const a = await fixtures.player();

      expect(
        await tournaments.addPlayersToTournament(admin.id, {
          tournamentId: t.tournament.id,
          playerIds: [a.id, crypto.randomUUID()],
        }),
      ).toEqual({
        ok: false,
        error: "One or more selected players no longer exist.",
      });
      expect(await tournamentRounds(t.tournament.id)).toEqual([]);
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
});
