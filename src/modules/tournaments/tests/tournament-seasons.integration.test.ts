import { beforeEach, describe, expect, it } from "vitest";

import { required } from "@/lib/required";
import * as clubs from "@/modules/clubs/server";
import * as seasons from "@/modules/seasons/server";
import * as tournaments from "@/modules/tournaments/server";
import { createFixtures } from "@/test/fixtures";

describe("Tournament Seasons", () => {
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

  beforeEach(async () => {
    admin = await fixtures.player({ isPlatformAdmin: true });
  });

  it("creates Season 1 for a Club's first Tournament", async () => {
    const { club, course, tee } = await fixture();
    const f = { club, course, tee };
    const tournament = await create(f);
    expect(await seasons.getClubSeasons(club.id)).toEqual([{ season: 1 }]);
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
    expect(await seasons.getClubSeasons(club.id)).toEqual([
      { season: 2 },
      { season: 1 },
    ]);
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
});
