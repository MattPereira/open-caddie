import { describe, expect, it } from "vitest";

import { required } from "@/lib/required";
import { createFixtures } from "@/test/fixtures";
import * as seasons from "../server";

describe("Standings' Counted Round limit", () => {
  const fixtures = createFixtures();

  const pointRules = {
    participation: 10,
    pars: 0,
    birdies: 0,
    eagles: 0,
    aces: 0,
    strokes: { positions: [0] },
    putts: { positions: [0] },
    greenies: { tiers: [{ maxFt: null, pts: 0 }] },
  };

  async function seasonOf(
    rounds: number,
    { countedRoundLimit }: { countedRoundLimit?: number | null } = {},
  ) {
    const club = await fixtures.club({ pointRules, countedRoundLimit });
    const first = await fixtures.tournament({ club });
    const on = { course: first.course, tee: first.tee };
    const later = await Promise.all(
      Array.from({ length: rounds - 1 }, (_, i) =>
        fixtures.tournament({
          club,
          on,
          date: `2026-02-${String(i + 1).padStart(2, "0")}`,
          seasonId: first.tournament.seasonId,
        }),
      ),
    );
    const player = await fixtures.player();
    await fixtures.clubMember(club.id, player.id);
    for (const t of [first, ...later])
      await fixtures.tournamentPlayer(t, player);
    return { clubId: club.id, playerId: player.id };
  }

  async function standingOf({
    clubId,
    playerId,
  }: {
    clubId: number;
    playerId: string;
  }) {
    const read = required(
      await seasons.getSeasonStandings({ clubId, season: 1 }),
      "Season standings",
    );
    const standing = required(
      read.players.find((each) => each.playerId === playerId),
      "Player standing",
    );
    return {
      countedRoundLimit: read.countedRoundLimit,
      countedRounds: standing.countedRounds,
      droppedRounds: standing.droppedRounds,
      total: standing.points.total,
    };
  }

  it("uses the Club's own limit", async () => {
    const own = await seasonOf(3, { countedRoundLimit: 2 });

    expect(await standingOf(own)).toEqual({
      countedRoundLimit: 2,
      countedRounds: 2,
      droppedRounds: 1,
      total: 20,
    });
  });

  it("counts every Round for a Club with no limit", async () => {
    const own = await seasonOf(3, { countedRoundLimit: null });

    expect(await standingOf(own)).toEqual({
      countedRoundLimit: null,
      countedRounds: 3,
      droppedRounds: 0,
      total: 30,
    });
  });

  it("gives a Club whose limit was never set 10", async () => {
    const own = await seasonOf(11);

    expect(await standingOf(own)).toEqual({
      countedRoundLimit: 10,
      countedRounds: 10,
      droppedRounds: 1,
      total: 100,
    });
  });

  it("keeps one Club's limit from affecting another's Standings", async () => {
    const strict = await seasonOf(3, { countedRoundLimit: 1 });
    const open = await seasonOf(3, { countedRoundLimit: null });

    expect(await standingOf(strict)).toMatchObject({
      countedRounds: 1,
      droppedRounds: 2,
    });
    expect(await standingOf(open)).toMatchObject({
      countedRounds: 3,
      droppedRounds: 0,
    });
  });
});
