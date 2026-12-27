import { beforeEach, describe, expect, it } from "vitest";

import { getSeasonStandings, startNextSeason } from "@/modules/seasons/server";
import { required } from "@/lib/required";
import { PointRulesSchema } from "../index";
import { pgCode } from "@/lib/pg-errors";
import { withTransaction } from "@/test/db/connections";
import { createFixtures } from "@/test/fixtures";
import * as clubs from "../server";
import type { PointRules } from "../index";

const POINT_RULES: PointRules = {
  participation: 5,
  pars: 1,
  birdies: 2,
  eagles: 3,
  aces: 10,
  strokes: { positions: [10, 5] },
  putts: { positions: [4] },
  greenies: {
    tiers: [
      { maxFt: 3, pts: 2 },
      { maxFt: null, pts: 1 },
    ],
  },
};

const LOGO = "https://example.com/logo.png";

describe("Clubs", () => {
  const fixtures = createFixtures();
  let admin: Awaited<ReturnType<typeof fixtures.player>>;
  let player: Awaited<ReturnType<typeof fixtures.player>>;

  function input(
    overrides: Partial<clubs.ClubWriteInput> = {},
  ): clubs.ClubWriteInput {
    const suffix = crypto.randomUUID();
    return {
      handle: `club-${suffix}`,
      name: `Club ${suffix}`,
      logo: LOGO,
      pointRules: POINT_RULES,
      ...overrides,
    };
  }

  beforeEach(async () => {
    admin = await fixtures.player({ platformAdmin: true });
    player = await fixtures.player();
  });

  describe("createClub", () => {
    it("creates a Club", async () => {
      const values = input();
      expect(await clubs.createClub(admin.id, values)).toEqual({
        ok: true,
        id: expect.any(Number),
      });
      expect(await clubs.getClubByHandle(values.handle)).toMatchObject({
        handle: values.handle,
        name: values.name,
        logo: LOGO,
        pointRules: POINT_RULES,
      });
    });

    it("starts a Club without Point Rules on 0 points, best 10 Rounds", async () => {
      const { handle, name } = input();
      await clubs.createClub(admin.id, { handle, name, logo: "" });

      const club = required(await clubs.getClubByHandle(handle), "Club");
      expect(club.countedRoundLimit).toBe(10);
      expect(club.pointRules).toEqual({
        participation: 0,
        pars: 0,
        birdies: 0,
        eagles: 0,
        aces: 0,
        strokes: { positions: [0] },
        putts: { positions: [0] },
        greenies: { tiers: [{ maxFt: null, pts: 0 }] },
      });
      expect(PointRulesSchema.safeParse(club.pointRules).success).toBe(true);
    });

    it("refuses a Player who isn't a Platform Admin", async () => {
      const values = input();
      const result = await clubs.createClub(player.id, values);
      expect(result).toEqual({
        ok: false,
        error: expect.stringMatching(/Platform Admin/),
      });
      expect(await clubs.getClubByHandle(values.handle)).toBeNull();
    });

    it("stores a blank logo as none", async () => {
      const values = input({ logo: "" });
      await clubs.createClub(admin.id, values);
      expect((await clubs.getClubByHandle(values.handle))?.logo).toBeNull();
    });

    it("refuses a handle already in use", async () => {
      const values = input();
      await clubs.createClub(admin.id, values);
      const result = await clubs.createClub(admin.id, {
        ...values,
        name: "Other",
      });
      expect(result).toEqual({
        ok: false,
        error: "A Club with that name already exists. Try a different name.",
      });
      expect((await clubs.getClubByHandle(values.handle))?.name).toBe(
        values.name,
      );
    });

    it("throws, rather than blaming the handle, on another database error", async () => {
      const thrown = await clubs
        .createClub(admin.id, input({ name: "Bad\u0000Name" }))
        .catch((e: unknown) => e);
      expect(pgCode(thrown)).toBe("22021");
    });
  });

  describe("Counted Round limit", () => {
    async function storedLimit(handle: string) {
      const club = required(await clubs.getClubByHandle(handle), "Club");
      const read = required(
        await getSeasonStandings({ clubId: club.id, season: 1 }),
        "Season standings",
      );
      return read.countedRoundLimit;
    }

    it("refuses a limit outside 1 to 99", async () => {
      for (const countedRoundLimit of [0, 100]) {
        const refused = await clubs
          .createClub(admin.id, input({ countedRoundLimit }))
          .catch((e: unknown) => e);
        expect(pgCode(refused)).toBe("23514");
      }
    });

    it("stores a limit from 1 to 99, or none", async () => {
      for (const countedRoundLimit of [1, 99, null]) {
        const values = input({ countedRoundLimit });
        await clubs.createClub(admin.id, values);
        expect(await storedLimit(values.handle)).toBe(countedRoundLimit);
      }
    });

    it("keeps the stored limit when an edit leaves it out", async () => {
      const values = input({ countedRoundLimit: 3 });
      await clubs.createClub(admin.id, values);
      const { countedRoundLimit: _, ...rest } = values;
      await clubs.updateClub(admin.id, { ...rest, name: "Renamed" });
      expect(await storedLimit(values.handle)).toBe(3);
    });

    it("changes the limit on an edit", async () => {
      const values = input({ countedRoundLimit: 3 });
      await clubs.createClub(admin.id, values);
      await clubs.updateClub(admin.id, { ...values, countedRoundLimit: null });
      expect(await storedLimit(values.handle)).toBeNull();
    });

    it("changes no limit to a number on an edit", async () => {
      const values = input({ countedRoundLimit: null });
      await clubs.createClub(admin.id, values);
      await clubs.updateClub(admin.id, { ...values, countedRoundLimit: 7 });
      expect(await storedLimit(values.handle)).toBe(7);
    });

    it("refuses a Player who isn't a Platform Admin a Club with a limit or none", async () => {
      for (const countedRoundLimit of [7, null]) {
        const values = input({ countedRoundLimit });
        expect(await clubs.createClub(player.id, values)).toEqual({
          ok: false,
          error: expect.stringMatching(/Platform Admin/),
        });
        expect(await clubs.getClubByHandle(values.handle)).toBeNull();
      }
    });

    it("refuses a Player who isn't a Platform Admin a new limit", async () => {
      const values = input({ countedRoundLimit: 3 });
      await clubs.createClub(admin.id, values);
      for (const countedRoundLimit of [7, null]) {
        expect(
          await clubs.updateClub(player.id, { ...values, countedRoundLimit }),
        ).toEqual({
          ok: false,
          error: expect.stringMatching(/Platform Admin/),
        });
      }
      expect(await storedLimit(values.handle)).toBe(3);
    });

    it("rescores a Past Season when the limit changes", async () => {
      const created = await fixtures.club({
        pointRules: POINT_RULES,
        countedRoundLimit: 1,
      });
      const first = await fixtures.tournament({ club: created });
      const second = await fixtures.tournament({
        club: created,
        on: { course: first.course, tee: first.tee },
        date: "2026-02-01",
        seasonId: first.tournament.seasonId,
      });
      const member = await fixtures.player();
      await fixtures.clubMember(created.id, member.id);
      for (const t of [first, second])
        await fixtures.tournamentPlayer(t, member);
      await withTransaction((tx) => startNextSeason(tx, created.id));

      async function pastStanding() {
        const read = required(
          await getSeasonStandings({ clubId: created.id, season: 1 }),
          "Past Season standings",
        );
        const standing = required(
          read.players.find((each) => each.playerId === member.id),
          "Player standing",
        );
        return {
          countedRounds: standing.countedRounds,
          droppedRounds: standing.droppedRounds,
        };
      }
      expect(await pastStanding()).toEqual({
        countedRounds: 1,
        droppedRounds: 1,
      });

      await clubs.updateClub(admin.id, {
        ...created,
        logo: "",
        pointRules: POINT_RULES,
        countedRoundLimit: null,
      });

      expect(await pastStanding()).toEqual({
        countedRounds: 2,
        droppedRounds: 0,
      });
    });
  });

  describe("updateClub", () => {
    async function existing() {
      const values = input();
      await clubs.createClub(admin.id, values);
      return values;
    }

    it("changes name, logo and Point Rules", async () => {
      const values = await existing();
      const pointRules = { ...POINT_RULES, participation: 9 };
      const result = await clubs.updateClub(admin.id, {
        handle: values.handle,
        name: "Renamed",
        logo: "",
        pointRules,
      });
      expect(result).toEqual({ ok: true });
      expect(await clubs.getClubByHandle(values.handle)).toMatchObject({
        name: "Renamed",
        logo: null,
        pointRules,
      });
    });

    it("refuses a Player who isn't a Platform Admin", async () => {
      const values = await existing();
      const result = await clubs.updateClub(player.id, {
        ...values,
        name: "Renamed",
      });
      expect(result).toEqual({
        ok: false,
        error: expect.stringMatching(/Platform Admin/),
      });
      expect((await clubs.getClubByHandle(values.handle))?.name).toBe(
        values.name,
      );
    });

    it("refuses an unknown handle", async () => {
      const result = await clubs.updateClub(admin.id, input());
      expect(result).toEqual({ ok: false, error: "Club not found." });
    });
  });

  async function club({ seasons = 0 } = {}) {
    const created = await fixtures.club({ pointRules: POINT_RULES });
    const seasonIds: Record<number, number> = {};
    for (let i = 0; i < seasons; i += 1) {
      const season = await withTransaction((tx) =>
        startNextSeason(tx, created.id),
      );
      seasonIds[season.number] = season.id;
    }
    return { club: created, seasonIds };
  }

  async function tournament(
    owner: { id: number; handle: string },
    seasonId: number,
  ) {
    await fixtures.tournament({ club: owner, seasonId });
  }

  describe("getAllClubsWithSeasons", () => {
    it("makes the highest-numbered Season the Current Season", async () => {
      const { club: created, seasonIds } = await club({ seasons: 3 });
      const row = (await clubs.getAllClubsWithSeasons()).find(
        (c) => c.id === created.id,
      );
      expect(row?.seasons.map((s) => s.number)).toEqual([1, 2, 3]);
      expect(row?.currentSeasonId).toBe(seasonIds[3]);
    });

    it("lists only each Club's own Seasons", async () => {
      const { club: created, seasonIds } = await club({ seasons: 1 });
      await club({ seasons: 2 });
      const row = (await clubs.getAllClubsWithSeasons()).find(
        (c) => c.id === created.id,
      );
      expect(row?.seasons.map((s) => s.id)).toEqual([seasonIds[1]]);
      expect(row?.currentSeasonId).toBe(seasonIds[1]);
    });

    it("has no Current Season when the Club has no Seasons", async () => {
      const { club: created } = await club();
      const row = (await clubs.getAllClubsWithSeasons()).find(
        (c) => c.id === created.id,
      );
      expect(row).toMatchObject({ seasons: [], currentSeasonId: null });
    });
  });

  describe("getAllClubsFull", () => {
    it("counts Club Members and Tournaments", async () => {
      const { club: created, seasonIds } = await club({ seasons: 2 });
      await fixtures.clubMember(created.id, (await fixtures.player()).id);
      await fixtures.clubMember(created.id, (await fixtures.player()).id);
      await tournament(created, seasonIds[1]);
      await tournament(created, seasonIds[2]);
      await tournament(created, seasonIds[2]);
      const row = (await clubs.getAllClubsFull()).find(
        (c) => c.id === created.id,
      );
      expect(row).toEqual({
        id: created.id,
        handle: created.handle,
        name: created.name,
        logo: null,
        pointRules: POINT_RULES,
        membersCount: 2,
        tournamentsCount: 3,
      });
    });

    it("counts zero for a Club with no Players or Tournaments", async () => {
      const { club: created } = await club();
      const row = (await clubs.getAllClubsFull()).find(
        (c) => c.id === created.id,
      );
      expect(row).toMatchObject({ membersCount: 0, tournamentsCount: 0 });
    });
  });

  describe("getClubByHandle", () => {
    it("returns the Club's details", async () => {
      const { club: created } = await club();
      expect(await clubs.getClubByHandle(created.handle)).toEqual({
        id: created.id,
        handle: created.handle,
        name: created.name,
        logo: null,
        pointRules: POINT_RULES,
        countedRoundLimit: 10,
      });
    });

    it("returns null for an unknown handle", async () => {
      expect(
        await clubs.getClubByHandle(`missing-${crypto.randomUUID()}`),
      ).toBeNull();
    });
  });
});
