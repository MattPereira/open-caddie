import { beforeEach, describe, expect, it } from "vitest";

import { startNextSeason } from "@/modules/seasons/server";
import { withTransaction } from "@/test/db/connections";
import { pgCode } from "@/lib/pg-errors";
import { createFixtures, PAR_THREE_HOLES } from "@/test/fixtures";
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

describe("Club Members", () => {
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

  describe("addClubMember", () => {
    async function existing() {
      const values = input();
      const created = await clubs.createClub(admin.id, values);
      if (!created.ok) throw new Error(created.error);
      return { id: created.id, handle: values.handle };
    }

    const memberIds = async (handle: string) =>
      (await clubs.getClubMembersByHandle(handle)).map((m) => m.id);

    it("adds the Player to the Club", async () => {
      const club = await existing();
      expect(
        await clubs.addClubMember(admin.id, {
          clubId: club.id,
          playerId: player.id,
        }),
      ).toEqual({ ok: true });
      expect(await memberIds(club.handle)).toEqual([player.id]);
    });

    it("is a no-op for a Player already in the Club", async () => {
      const club = await existing();
      const values = { clubId: club.id, playerId: player.id };
      await clubs.addClubMember(admin.id, values);
      expect(await clubs.addClubMember(admin.id, values)).toEqual({ ok: true });
      expect(await memberIds(club.handle)).toEqual([player.id]);
    });

    it("refuses a Player who isn't a Platform Admin", async () => {
      const club = await existing();
      const result = await clubs.addClubMember(player.id, {
        clubId: club.id,
        playerId: player.id,
      });
      expect(result).toEqual({
        ok: false,
        error: expect.stringMatching(/Platform Admin/),
      });
      expect(await memberIds(club.handle)).toEqual([]);
    });

    it("refuses an unknown Club or Player", async () => {
      const club = await existing();
      expect(
        await clubs.addClubMember(admin.id, {
          clubId: club.id,
          playerId: crypto.randomUUID(),
        }),
      ).toEqual({ ok: false, error: "Club or Player not found." });
      expect(
        await clubs.addClubMember(admin.id, {
          clubId: 2_000_000_000,
          playerId: player.id,
        }),
      ).toEqual({ ok: false, error: "Club or Player not found." });
    });

    it("throws, rather than blaming the Club or Player, on another database error", async () => {
      const thrown = await clubs
        .addClubMember(admin.id, { clubId: 2 ** 31, playerId: player.id })
        .catch((e: unknown) => e);
      expect(pgCode(thrown)).toBe("22003");
    });
  });

  describe("removeClubMember", () => {
    async function withMember() {
      const values = input();
      const created = await clubs.createClub(admin.id, values);
      if (!created.ok) throw new Error(created.error);
      const membership = { clubId: created.id, playerId: player.id };
      await clubs.addClubMember(admin.id, membership);
      return { handle: values.handle, membership };
    }

    const memberIds = async (handle: string) =>
      (await clubs.getClubMembersByHandle(handle)).map((m) => m.id);

    it("removes the Player from the Club", async () => {
      const { handle, membership } = await withMember();
      expect(await clubs.removeClubMember(admin.id, membership)).toEqual({
        ok: true,
      });
      expect(await memberIds(handle)).toEqual([]);
    });

    it("is a no-op for a Player not in the Club", async () => {
      const { handle, membership } = await withMember();
      await clubs.removeClubMember(admin.id, membership);
      expect(await clubs.removeClubMember(admin.id, membership)).toEqual({
        ok: true,
      });
      expect(await memberIds(handle)).toEqual([]);
    });

    it("refuses a Player who isn't a Platform Admin", async () => {
      const { handle, membership } = await withMember();
      expect(await clubs.removeClubMember(player.id, membership)).toEqual({
        ok: false,
        error: expect.stringMatching(/Platform Admin/),
      });
      expect(await memberIds(handle)).toEqual([player.id]);
    });
  });

  describe("getClubMemberIds", () => {
    it("holds the Club's current Club Members and no one else's", async () => {
      const [one, other] = await Promise.all([
        clubs.createClub(admin.id, input()),
        clubs.createClub(admin.id, input()),
      ]);
      if (!one.ok) throw new Error(one.error);
      if (!other.ok) throw new Error(other.error);
      await clubs.addClubMember(admin.id, {
        clubId: one.id,
        playerId: player.id,
      });
      await clubs.addClubMember(admin.id, {
        clubId: other.id,
        playerId: admin.id,
      });

      expect(await clubs.getClubMemberIds(one.id)).toEqual(
        new Set([player.id]),
      );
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

  async function round(playerId: string, { greenies = 0 } = {}) {
    const { id: roundId } = await fixtures.tournamentRound({ playerId });
    const holes = PAR_THREE_HOLES.slice(0, greenies);
    if (holes.length > 0) {
      await fixtures.scores(
        roundId,
        holes.map((hole) => ({ hole, strokes: 3, putts: 1 })),
      );
      for (const hole of holes) {
        await fixtures.greenie(roundId, hole, { feet: 5, inches: 0 });
      }
    }
  }

  describe("getClubMembersByHandle", () => {
    it("returns Club Members with Round and Greenie counts", async () => {
      const { club: created } = await club();
      const { club: other } = await club();
      const regular = await fixtures.player();
      const newcomer = await fixtures.player();
      const outsider = await fixtures.player();
      await fixtures.clubMember(created.id, regular.id);
      await fixtures.clubMember(created.id, newcomer.id);
      await fixtures.clubMember(other.id, outsider.id);
      await round(regular.id, { greenies: 2 });
      await round(regular.id);

      const players = await clubs.getClubMembersByHandle(created.handle);
      const counts = Object.fromEntries(
        players.map((p) => [p.id, [p.roundsCount, p.greeniesCount]]),
      );
      expect(counts).toEqual({ [regular.id]: [2, 2], [newcomer.id]: [0, 0] });
    });

    it("returns no Club Member's email", async () => {
      const { club: created } = await club();
      const member = await fixtures.player();
      await fixtures.clubMember(created.id, member.id);

      const [listed] = await clubs.getClubMembersByHandle(created.handle);

      expect(listed.id).toBe(member.id);
      expect(listed).not.toHaveProperty("email");
    });

    it("orders Club Members by first name, last name, then Player id", async () => {
      const { club: created } = await club();
      const tied = [
        await fixtures.player({ firstName: "Aa", lastName: "Bb" }),
        await fixtures.player({ firstName: "Aa", lastName: "Bb" }),
        await fixtures.player({ firstName: "Aa", lastName: "Bb" }),
      ].map((p) => p.id);
      const first = await fixtures.player({ firstName: "Aa", lastName: "Aa" });
      for (const id of [...tied, first.id]) {
        await fixtures.clubMember(created.id, id);
      }

      const members = await clubs.getClubMembersByHandle(created.handle);

      expect(members.map((m) => m.id)).toEqual([first.id, ...tied.sort()]);
    });
  });
});
