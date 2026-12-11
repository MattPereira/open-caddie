import { describe, expect, it } from "vitest";

import { required } from "@/lib/required";
import { removeClubMember } from "@/modules/clubs/server";
import {
  deleteTournament,
  getTournamentById,
} from "@/modules/tournaments/server";
import { createFixtures, fixturePar } from "@/test/fixtures";
import * as seasons from "../server";

describe("Standings", () => {
  const fixtures = createFixtures();

  type Course = Awaited<ReturnType<typeof fixtures.course>>;
  type Player = Awaited<ReturnType<typeof fixtures.player>>;
  type Tournament = Awaited<ReturnType<typeof fixtures.tournament>>;

  const pointRules = {
    participation: 10,
    pars: 1,
    birdies: 3,
    eagles: 5,
    aces: 15,
    strokes: { positions: [20, 10, 5] },
    putts: { positions: [8, 4] },
    greenies: {
      tiers: [
        { maxFt: 3, pts: 6 },
        { maxFt: 10, pts: 3 },
        { maxFt: null, pts: 1 },
      ],
    },
  };

  async function club() {
    const owner = await fixtures.club({ pointRules });
    const t = await fixtures.tournament({ club: owner });
    return { t, clubId: owner.id };
  }

  async function tournament(
    owner: Tournament,
    on: Course,
    date: string,
    { startNextSeason = false } = {},
  ) {
    return fixtures.tournament({
      club: owner.club,
      on,
      date,
      seasonId: startNextSeason ? null : owner.tournament.seasonId,
      startNextSeason,
    });
  }

  async function enter(t: Tournament, player: Player) {
    await fixtures.clubMember(t.club.id, player.id);
    return enterAsGuest(t, player);
  }

  async function enterAsGuest(t: Tournament, player: Player) {
    return (await fixtures.tournamentPlayer(t, player)).round;
  }

  // Strokes per hole default to par; holes not listed in `holes` are left
  // unplayed when `holes` is given.
  async function card(
    roundId: number,
    {
      strokes = {},
      putts = () => 2,
      holes = 18,
    }: {
      strokes?: Record<number, number> | ((hole: number) => number);
      putts?: (hole: number) => number | null;
      holes?: number;
    } = {},
  ) {
    const strokesFor = (hole: number) =>
      typeof strokes === "function"
        ? strokes(hole)
        : (strokes[hole] ?? fixturePar(hole));
    await fixtures.scores(
      roundId,
      Array.from({ length: holes }, (_, index) => ({
        hole: index + 1,
        strokes: strokesFor(index + 1),
        putts: putts(index + 1),
      })),
    );
  }

  async function greenie(
    roundId: number,
    hole: number,
    feet: number,
    inches: number,
  ) {
    await fixtures.greenie(roundId, hole, { feet, inches });
  }

  function points(values: Partial<Record<string, number>> & { total: number }) {
    return {
      participation: 0,
      strokes: 0,
      putts: 0,
      greenies: 0,
      pars: 0,
      birdies: 0,
      eagles: 0,
      aces: 0,
      ...values,
    };
  }

  it("scores a Season across several Tournaments and courses", async () => {
    const { t, clubId } = await club();
    const courseA = { course: t.course, tee: t.tee };
    const courseB = await fixtures.course();
    const first = t;
    const second = await tournament(t, courseB, "2026-02-01");
    const [fillers, [x, y, z]] = await Promise.all([
      Promise.all(
        Array.from({ length: 9 }, (_, i) =>
          tournament(t, courseA, `2025-12-0${i + 1}`),
        ),
      ),
      Promise.all([fixtures.player(), fixtures.player(), fixtures.player()]),
    ]);

    // First Tournament: x pars every hole; y aces 3 and birdies 7;
    // z stops after 9 holes with an eagle on 1.
    const x1 = await enter(first, x);
    await card(x1.id);
    await greenie(x1.id, 7, 8, 6);
    const y1 = await enter(first, y);
    await card(y1.id, {
      strokes: (hole) => (hole === 3 ? 1 : hole === 7 ? 2 : 5),
      putts: (hole) => (hole === 3 ? 0 : 1),
    });
    await greenie(y1.id, 12, 15, 0);
    const z1 = await enter(first, z);
    await card(z1.id, { strokes: { 1: 2 }, holes: 9 });
    await greenie(z1.id, 3, 2, 0);

    // Second Tournament: x shoots 5s with no putt on 18; y birdies 1.
    const x2 = await enter(second, x);
    await card(x2.id, {
      strokes: () => 5,
      putts: (hole) => (hole === 18 ? null : 2),
    });
    const y2 = await enter(second, y);
    await card(y2.id, { strokes: { 1: 3 } });

    // x enters 9 more Tournaments without a score: participation only.
    const fillerRounds = [];
    for (const filler of fillers) fillerRounds.push(await enter(filler, x));

    const read = await seasons.getSeasonStandings({ clubId, season: 1 });

    expect(read?.tournaments.map((tt) => tt.id)).toEqual([
      second.tournament.id,
      first.tournament.id,
      ...fillers.map((f) => f.tournament.id).reverse(),
    ]);

    const [secondRead, firstRead] = required(
      read,
      "Season standings",
    ).tournaments;
    expect(firstRead).toMatchObject({
      courseHandle: courseA.course.handle,
      season: 1,
    });
    expect(secondRead.courseHandle).toBe(courseB.course.handle);

    expect(
      firstRead.rounds.map((round) => ({
        roundId: round.id,
        courseHandle: round.courseHandle,
        totalStrokes: round.totalStrokes,
        totalPutts: round.totalPutts,
        isComplete: round.isComplete,
        playerIndex: round.playerIndex,
        netStrokes: round.netStrokes,
        points: round.points,
      })),
    ).toEqual([
      {
        roundId: x1.id,
        courseHandle: courseA.course.handle,
        totalStrokes: 68,
        totalPutts: 36,
        isComplete: true,
        playerIndex: null,
        netStrokes: 68,
        points: points({
          participation: 10,
          strokes: 20,
          putts: 4,
          greenies: 3,
          pars: 18,
          total: 55,
        }),
      },
      {
        roundId: y1.id,
        courseHandle: courseA.course.handle,
        totalStrokes: 83,
        totalPutts: 17,
        isComplete: true,
        playerIndex: null,
        netStrokes: 83,
        // The hole in one earns ace points only, not eagle points too.
        points: points({
          participation: 10,
          strokes: 10,
          putts: 8,
          greenies: 1,
          birdies: 3,
          aces: 15,
          total: 47,
        }),
      },
      {
        roundId: z1.id,
        courseHandle: courseA.course.handle,
        totalStrokes: 32,
        totalPutts: 18,
        isComplete: false,
        playerIndex: null,
        netStrokes: null,
        // Incomplete: no position points, but scoring and Greenie points.
        points: points({
          participation: 10,
          greenies: 6,
          pars: 8,
          eagles: 5,
          total: 29,
        }),
      },
    ]);

    expect(
      secondRead.rounds.map((round) => ({
        roundId: round.id,
        courseHandle: round.courseHandle,
        netStrokes: round.netStrokes,
        points: round.points,
      })),
    ).toEqual([
      {
        roundId: y2.id,
        courseHandle: courseB.course.handle,
        netStrokes: 67,
        points: points({
          participation: 10,
          strokes: 20,
          putts: 8,
          pars: 17,
          birdies: 3,
          total: 58,
        }),
      },
      {
        roundId: x2.id,
        courseHandle: courseB.course.handle,
        netStrokes: 90,
        // Putts missing on one hole: no Putts position points.
        points: points({ participation: 10, strokes: 10, total: 20 }),
      },
    ]);

    expect(
      read?.players.map((standing) => ({
        position: standing.position,
        tied: standing.tied,
        playerId: standing.playerId,
        roundsPlayed: standing.roundsPlayed,
        countedRounds: standing.countedRounds,
        droppedRounds: standing.droppedRounds,
        total: standing.points.total,
      })),
    ).toEqual([
      {
        position: 1,
        tied: false,
        playerId: x.id,
        roundsPlayed: 11,
        countedRounds: 10,
        droppedRounds: 1,
        total: 155,
      },
      {
        position: 2,
        tied: false,
        playerId: y.id,
        roundsPlayed: 2,
        countedRounds: 2,
        droppedRounds: 0,
        total: 105,
      },
      {
        position: 3,
        tied: false,
        playerId: z.id,
        roundsPlayed: 1,
        countedRounds: 1,
        droppedRounds: 0,
        total: 29,
      },
    ]);

    // Equal-point Rounds are counted in Round order, so the last one drops.
    const dropped = required(fillerRounds.at(-1), "last filler Round");
    expect(
      read?.players[0].roundBreakdown.map((round) => [round.id, round.counted]),
    ).toEqual([
      [x1.id, true],
      [x2.id, true],
      ...fillerRounds.map((round) => [round.id, round.id !== dropped.id]),
    ]);
    expect(read?.players[0].points).toEqual(
      points({
        participation: 100,
        strokes: 30,
        putts: 4,
        greenies: 3,
        pars: 18,
        total: 155,
      }),
    );
  });

  it("builds the Player Index from earlier Seasons of the same Club only", async () => {
    const { t, clubId } = await club();
    const course = { course: t.course, tee: t.tee };
    const player = await fixtures.player();
    const prior1 = await enter(
      await tournament(t, course, "2025-02-01"),
      player,
    );
    await card(prior1.id, { strokes: (hole) => (hole === 18 ? 8 : 4) }); // 76
    const prior2 = await enter(
      await tournament(t, course, "2025-03-01"),
      player,
    );
    await card(prior2.id, { strokes: (hole) => (hole === 18 ? 10 : 4) }); // 78
    // A better Round for another Club must not count.
    const elsewhere = await fixtures.tournament();
    const otherClubRound = await enter(
      await tournament(elsewhere, elsewhere, "2025-04-01"),
      player,
    );
    await card(otherClubRound.id, { strokes: () => 4 }); // 72

    const current = await enter(
      await tournament(t, course, "2026-03-01", { startNextSeason: true }),
      player,
    );
    await card(current.id, { strokes: (hole) => (hole === 18 ? 12 : 4) }); // 80

    const read = await seasons.getSeasonStandings({ clubId, season: 2 });

    expect(read?.tournaments).toHaveLength(1);
    const [round] = required(read, "Season standings").tournaments[0].rounds;
    expect(round.id).toBe(current.id);
    // Differentials of the 76 and 78 on a 72 / slope 120 tee average to
    // 4.71, a Playing Handicap of 5.
    expect(round.playerIndex).toBeCloseTo(4.708, 3);
    expect(round.netStrokes).toBeCloseTo(75);
  });

  it("builds the Player Index from the best 2 of the last 4 prior Rounds", async () => {
    const { t, clubId } = await club();
    const course = { course: t.course, tee: t.tee };
    const player = await fixtures.player();
    // Oldest first. The 72 is the best Round but falls outside the last 4.
    const grosses = [72, 80, 77, 84, 79];
    for (const [index, gross] of grosses.entries()) {
      const prior = await enter(
        await tournament(t, course, `2025-0${index + 2}-01`),
        player,
      );
      await card(prior.id, {
        strokes: (hole) => (hole === 18 ? gross - 68 : 4),
      });
    }

    const current = await enter(
      await tournament(t, course, "2026-03-01", { startNextSeason: true }),
      player,
    );
    await card(current.id, { strokes: (hole) => (hole === 18 ? 12 : 4) }); // 80

    const read = await seasons.getSeasonStandings({ clubId, season: 2 });

    const [round] = required(read, "Season standings").tournaments[0].rounds;
    // The 77 and 79 (differentials 4.71 and 6.59) average to 5.65, a
    // Playing Handicap of 6.
    expect(round.playerIndex).toBeCloseTo(5.65, 3);
    expect(round.playingHandicap).toBeCloseTo(6);
    expect(round.netStrokes).toBeCloseTo(74);
  });

  it("feeds earlier Rounds of the same Season into a later Round's Player Index", async () => {
    const { t, clubId } = await club();
    const course = { course: t.course, tee: t.tee };
    const player = await fixtures.player();
    const first = await enter(
      await tournament(t, course, "2025-02-01"),
      player,
    );
    await card(first.id, { strokes: (hole) => (hole === 18 ? 8 : 4) }); // 76
    const second = await enter(
      await tournament(t, course, "2025-03-01"),
      player,
    );
    await card(second.id, { strokes: (hole) => (hole === 18 ? 10 : 4) }); // 78
    const third = await enter(
      await tournament(t, course, "2025-04-01"),
      player,
    );
    await card(third.id, { strokes: (hole) => (hole === 18 ? 12 : 4) }); // 80

    const read = await seasons.getSeasonStandings({ clubId, season: 1 });

    const rounds = new Map(
      required(read, "Season standings")
        .tournaments.flatMap((tt) => tt.rounds)
        .map((round) => [round.id, round]),
    );
    // Fewer than 2 prior Rounds: scratch.
    expect(rounds.get(first.id)).toMatchObject({
      playerIndex: null,
      netStrokes: 76,
    });
    expect(rounds.get(second.id)).toMatchObject({
      playerIndex: null,
      netStrokes: 78,
    });
    expect(rounds.get(third.id)?.playerIndex).toBeCloseTo(4.708, 3);
    expect(rounds.get(third.id)?.netStrokes).toBeCloseTo(75);
  });

  it("reads the given Club and only its Tournaments and Rounds", async () => {
    const { t, clubId } = await club();
    const own = await fixtures.tournamentPlayer(t);
    await fixtures.clubMember(clubId, own.player.id);
    // Another Club with its own Season 1 on the same date.
    await fixtures.tournamentPlayer(await fixtures.tournament());

    const read = await seasons.getSeasonStandings({ clubId, season: 1 });

    expect(read?.club).toEqual(t.club);
    expect(read?.tournaments.map((tt) => tt.id)).toEqual([t.tournament.id]);
    expect(read?.players.map((p) => p.playerId)).toEqual([own.player.id]);
  });

  it("orders same-day Tournaments newest-created first", async () => {
    const { t, clubId } = await club();
    const sameDay = await tournament(
      t,
      { course: t.course, tee: t.tee },
      "2026-01-01",
    );

    const read = await seasons.getSeasonStandings({ clubId, season: 1 });

    expect(read?.tournaments.map((tt) => tt.id)).toEqual([
      sameDay.tournament.id,
      t.tournament.id,
    ]);
  });

  it("returns empty Standings for a Season with no Tournaments", async () => {
    const { t, clubId } = await club();
    expect(
      await deleteTournament(await fixtures.admin(), t.tournament.id),
    ).toEqual({ ok: true });

    const read = await seasons.getSeasonStandings({ clubId, season: 1 });

    expect(read).toMatchObject({ tournaments: [], players: [] });
  });

  describe("with Guests", () => {
    async function memberStanding(clubId: number, playerId: string) {
      const read = required(
        await seasons.getSeasonStandings({ clubId, season: 1 }),
        "Season standings",
      );
      return read.players.find((standing) => standing.playerId === playerId);
    }

    it("gives a Guest no Standings row and their position points to the best Club Member", async () => {
      const { t, clubId } = await club();
      const [guest, best, second] = await Promise.all([
        fixtures.player(),
        fixtures.player(),
        fixtures.player(),
      ]);
      const guestRound = await enterAsGuest(t, guest);
      await card(guestRound.id, { strokes: () => 3, putts: () => 1 });
      const bestRound = await enter(t, best);
      await card(bestRound.id, { strokes: () => 4, putts: () => 1 });
      const secondRound = await enter(t, second);
      await card(secondRound.id, { strokes: () => 5, putts: () => 2 });

      const read = await seasons.getSeasonStandings({ clubId, season: 1 });

      expect(read?.players.map((standing) => standing.playerId)).toEqual([
        best.id,
        second.id,
      ]);
      expect(read?.tournaments[0].rounds.map((round) => round.id)).toEqual([
        bestRound.id,
        secondRound.id,
      ]);
      expect(read?.players[0].points).toMatchObject({
        strokes: 20,
        putts: 8,
      });
      expect(read?.players[1].points).toMatchObject({
        strokes: 10,
        putts: 4,
      });
    });

    it("keeps a Club Member's Greenie points when a Guest is closer on that hole", async () => {
      const { t, clubId } = await club();
      const [guest, member] = await Promise.all([
        fixtures.player(),
        fixtures.player(),
      ]);
      const guestRound = await enterAsGuest(t, guest);
      await card(guestRound.id);
      await greenie(guestRound.id, 3, 1, 0);
      const memberRound = await enter(t, member);
      await card(memberRound.id);
      await greenie(memberRound.id, 3, 8, 0);

      expect((await memberStanding(clubId, member.id))?.points.greenies).toBe(
        3,
      );
      expect(await memberStanding(clubId, guest.id)).toBeUndefined();
    });

    it("counts a Guest's earlier Rounds once they become a Club Member", async () => {
      const { t, clubId } = await club();
      const player = await fixtures.player();
      await card((await enterAsGuest(t, player)).id);
      expect(await memberStanding(clubId, player.id)).toBeUndefined();

      await fixtures.clubMember(clubId, player.id);

      expect(await memberStanding(clubId, player.id)).toMatchObject({
        roundsPlayed: 1,
        points: { participation: 10, strokes: 20, pars: 18 },
      });
    });

    it("stops counting a removed Club Member's Rounds", async () => {
      const { t, clubId } = await club();
      const player = await fixtures.player();
      await card((await enter(t, player)).id);
      expect(await memberStanding(clubId, player.id)).toBeDefined();

      await removeClubMember(await fixtures.admin(), {
        clubId,
        playerId: player.id,
      });

      expect(await memberStanding(clubId, player.id)).toBeUndefined();
    });

    // The Tournament's Ranking, Leaderboard and Skins are computed from
    // these Rounds, so a Guest still plays in them.
    it("leaves Guests in the Tournament's own Rounds", async () => {
      const { t } = await club();
      const guest = await fixtures.player();
      const guestRound = await enterAsGuest(t, guest);

      const tournament = required(
        await getTournamentById(t.tournament.id),
        "Tournament",
      );

      expect(tournament.rounds.map((round) => round.id)).toContain(
        guestRound.id,
      );
    });
  });

  it("returns nothing for an unknown Club", async () => {
    expect(
      await seasons.getSeasonStandings({ clubId: -1, season: 1 }),
    ).toBeNull();
  });
});
