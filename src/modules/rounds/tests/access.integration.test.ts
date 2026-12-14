import { describe, expect, it } from "vitest";

import { getEventRoundAccess, getRoundAccess } from "../server";
import { createFixtures } from "@/test/fixtures";

describe("Round access", () => {
  const fixtures = createFixtures();

  const NO_ACCESS = { canScore: false, canManage: false, others: [] };

  function sorted(ids: number[]) {
    return [...ids].sort((a, b) => a - b);
  }

  async function accessOf(viewerPlayerId: string, roundId: number) {
    const access = await getRoundAccess(viewerPlayerId, roundId);
    if (!access) throw new Error("Round not found");
    return {
      canScore: access.canScore,
      canManage: access.canManage,
      others: sorted(access.otherScorableRoundIds),
    };
  }

  it("lets the Round's player score and manage, with their Pairing mates' Rounds as others", async () => {
    const t = await fixtures.tournament();
    const player = await fixtures.tournamentPlayer(t);
    const mate = await fixtures.tournamentPlayer(t);
    await fixtures.pairing(t.tournament.id, [player.round.id, mate.round.id]);

    expect(
      await getRoundAccess(player.player.id, player.round.id),
    ).toMatchObject({
      canScore: true,
      canManage: true,
      otherScorableRoundIds: [mate.round.id],
    });
  });

  it("lets an admin score and manage any Round, with its whole Pairing as others", async () => {
    const t = await fixtures.tournament();
    const target = await fixtures.tournamentPlayer(t);
    const mate = await fixtures.tournamentPlayer(t);
    await fixtures.pairing(t.tournament.id, [target.round.id, mate.round.id]);
    const admin = await fixtures.player({ isPlatformAdmin: true });

    expect(await accessOf(admin.id, target.round.id)).toEqual({
      canScore: true,
      canManage: true,
      others: [mate.round.id],
    });
  });

  it("lets a Pairing mate score but not manage, with the rest of the Pairing as others", async () => {
    const t = await fixtures.tournament();
    const marker = await fixtures.tournamentPlayer(t);
    const target = await fixtures.tournamentPlayer(t);
    const third = await fixtures.tournamentPlayer(t);
    await fixtures.pairing(t.tournament.id, [
      marker.round.id,
      target.round.id,
      third.round.id,
    ]);

    expect(await accessOf(marker.player.id, target.round.id)).toEqual({
      canScore: true,
      canManage: false,
      others: sorted([marker.round.id, third.round.id]),
    });
  });

  it("gives a player in another Pairing no access", async () => {
    const t = await fixtures.tournament();
    const outsider = await fixtures.tournamentPlayer(t);
    const target = await fixtures.tournamentPlayer(t);
    const mate = await fixtures.tournamentPlayer(t);
    await fixtures.pairing(t.tournament.id, [outsider.round.id]);
    await fixtures.pairing(t.tournament.id, [target.round.id, mate.round.id]);

    expect(await accessOf(outsider.player.id, target.round.id)).toEqual(
      NO_ACCESS,
    );
  });

  it("gives a Tournament player in no Pairing no access to a paired Round", async () => {
    const t = await fixtures.tournament();
    const ungrouped = await fixtures.tournamentPlayer(t);
    const target = await fixtures.tournamentPlayer(t);
    await fixtures.pairing(t.tournament.id, [target.round.id]);

    expect(await accessOf(ungrouped.player.id, target.round.id)).toEqual(
      NO_ACCESS,
    );
  });

  it("leaves a player in no Pairing scoring and managing only their own Round", async () => {
    const t = await fixtures.tournament();
    const ungrouped = await fixtures.tournamentPlayer(t);
    const paired = await fixtures.tournamentPlayer(t);
    await fixtures.pairing(t.tournament.id, [paired.round.id]);

    expect(await accessOf(ungrouped.player.id, ungrouped.round.id)).toEqual({
      canScore: true,
      canManage: true,
      others: [],
    });
  });

  it("grants no Scorer access to other players in a Tournament with no Pairings", async () => {
    const t = await fixtures.tournament();
    const other = await fixtures.tournamentPlayer(t);
    const target = await fixtures.tournamentPlayer(t);

    expect(await accessOf(other.player.id, target.round.id)).toEqual(NO_ACCESS);
    expect(await accessOf(target.player.id, target.round.id)).toEqual({
      canScore: true,
      canManage: true,
      others: [],
    });
  });

  it("lets a Match's other player score but not manage, with the other Match Rounds as others", async () => {
    const { players } = await fixtures.match(3);
    const [marker, target, third] = players;

    expect(await accessOf(marker.player.id, target.round.id)).toEqual({
      canScore: true,
      canManage: false,
      others: sorted([marker.round.id, third.round.id]),
    });
  });

  it("lets a Match creator who isn't playing score every Match Round but manage none", async () => {
    const { creator, players } = await fixtures.match(2, {
      creatorPlays: false,
    });
    const [target, other] = players;

    expect(await accessOf(creator.id, target.round.id)).toEqual({
      canScore: true,
      canManage: false,
      others: [other.round.id],
    });
  });

  it("gives a non-member of a Match no access", async () => {
    const { players } = await fixtures.match(2);
    const stranger = await fixtures.player();

    expect(await accessOf(stranger.id, players[1].round.id)).toEqual(NO_ACCESS);
  });

  it("lists other Rounds by player name", async () => {
    const t = await fixtures.tournament();
    const named = async (lastName: string) =>
      fixtures.tournamentPlayer(t, await fixtures.player({ lastName }));
    const viewer = await named("Mid");
    const zed = await named("Zed");
    const abe = await named("Abe");
    await fixtures.pairing(t.tournament.id, [
      viewer.round.id,
      zed.round.id,
      abe.round.id,
    ]);

    expect(
      (await getRoundAccess(viewer.player.id, viewer.round.id))
        ?.otherScorableRoundIds,
    ).toEqual([abe.round.id, zed.round.id]);
  });

  it("lets a casual Round's player score and manage it alone", async () => {
    const round = await fixtures.casualRound();

    expect(await accessOf(round.playerId, round.id)).toEqual({
      canScore: true,
      canManage: true,
      others: [],
    });
  });

  it("returns null for a Round that doesn't exist", async () => {
    const viewer = await fixtures.player();

    expect(await getRoundAccess(viewer.id, 2_147_483_000)).toBeNull();
  });
});

describe("Event Round access", () => {
  const fixtures = createFixtures();

  function sorted(ids: number[]) {
    return [...ids].sort((a, b) => a - b);
  }

  async function eventAccessOf(
    viewerPlayerId: string,
    event: { kind: "tournament" | "match"; id: number },
  ) {
    const access = await getEventRoundAccess(
      viewerPlayerId,
      event.kind,
      event.id,
    );
    return {
      scorable: sorted(access.scorableRoundIds),
      manageable: sorted(access.manageableRoundIds),
      canImportScorecard: access.canImportScorecard,
    };
  }

  it("lets a Pairing mate score and import their Pairing's Rounds only", async () => {
    const t = await fixtures.tournament();
    const marker = await fixtures.tournamentPlayer(t);
    const mate = await fixtures.tournamentPlayer(t);
    const other = await fixtures.tournamentPlayer(t);
    await fixtures.pairing(t.tournament.id, [marker.round.id, mate.round.id]);
    await fixtures.pairing(t.tournament.id, [other.round.id]);

    expect(
      await eventAccessOf(marker.player.id, {
        kind: "tournament",
        id: t.tournament.id,
      }),
    ).toEqual({
      scorable: sorted([marker.round.id, mate.round.id]),
      manageable: [marker.round.id],
      canImportScorecard: true,
    });
  });

  it("leaves a Tournament player in no Pairing their own Round and no import", async () => {
    const t = await fixtures.tournament();
    await fixtures.tournamentPlayer(t);
    const ungrouped = await fixtures.tournamentPlayer(t);
    const paired = await fixtures.tournamentPlayer(t);
    await fixtures.pairing(t.tournament.id, [paired.round.id]);

    expect(
      await eventAccessOf(ungrouped.player.id, {
        kind: "tournament",
        id: t.tournament.id,
      }),
    ).toEqual({
      scorable: [ungrouped.round.id],
      manageable: [ungrouped.round.id],
      canImportScorecard: false,
    });
  });

  it("lets an admin score, manage and import every Round in the event", async () => {
    const t = await fixtures.tournament();
    const first = await fixtures.tournamentPlayer(t);
    const second = await fixtures.tournamentPlayer(t);
    const admin = await fixtures.player({ isPlatformAdmin: true });
    const all = sorted([first.round.id, second.round.id]);

    expect(
      await eventAccessOf(admin.id, {
        kind: "tournament",
        id: t.tournament.id,
      }),
    ).toEqual({ scorable: all, manageable: all, canImportScorecard: true });
  });

  it("lets a Match player score and import every Match Round, managing only their own", async () => {
    const { match, players } = await fixtures.match(2);
    const [creator, self] = players;

    expect(
      await eventAccessOf(self.player.id, { kind: "match", id: match.id }),
    ).toEqual({
      scorable: sorted([self.round.id, creator.round.id]),
      manageable: [self.round.id],
      canImportScorecard: true,
    });
  });

  it("lets a Match creator who isn't playing score and import every Match Round", async () => {
    const { match, creator, players } = await fixtures.match(2, {
      creatorPlays: false,
    });

    expect(
      await eventAccessOf(creator.id, { kind: "match", id: match.id }),
    ).toEqual({
      scorable: sorted(players.map((player) => player.round.id)),
      manageable: [],
      canImportScorecard: true,
    });
  });

  it("gives a non-member of a Match nothing", async () => {
    const { match } = await fixtures.match(2);
    const stranger = await fixtures.player();

    expect(
      await eventAccessOf(stranger.id, { kind: "match", id: match.id }),
    ).toEqual({ scorable: [], manageable: [], canImportScorecard: false });
  });
});

describe("Event Round access agrees with Round access", () => {
  const fixtures = createFixtures();

  async function accessByBothPaths(
    viewerPlayerIds: string[],
    event: { kind: "tournament" | "match"; id: number },
    roundIds: number[],
  ) {
    const fromEvent = [];
    const fromRounds = [];
    for (const viewerPlayerId of viewerPlayerIds) {
      const eventAccess = await getEventRoundAccess(
        viewerPlayerId,
        event.kind,
        event.id,
      );
      fromEvent.push({
        viewerPlayerId,
        scorable: new Set(eventAccess.scorableRoundIds),
        manageable: new Set(eventAccess.manageableRoundIds),
      });

      const roundAccess = await Promise.all(
        roundIds.map(async (roundId) => ({
          roundId,
          access: await getRoundAccess(viewerPlayerId, roundId),
        })),
      );
      const idsWhere = (allowed: "canScore" | "canManage") =>
        roundAccess
          .filter(({ access }) => access?.[allowed])
          .map(({ roundId }) => roundId);
      fromRounds.push({
        viewerPlayerId,
        scorable: new Set(idsWhere("canScore")),
        manageable: new Set(idsWhere("canManage")),
      });
    }
    return { fromEvent, fromRounds };
  }

  it("in a Tournament with Pairings, a lone Pairing and a player in none", async () => {
    const t = await fixtures.tournament();
    const pairedA = await fixtures.tournamentPlayer(t);
    const pairedB = await fixtures.tournamentPlayer(t);
    const pairedC = await fixtures.tournamentPlayer(t);
    const alone = await fixtures.tournamentPlayer(t);
    const ungrouped = await fixtures.tournamentPlayer(t);
    await fixtures.pairing(t.tournament.id, [
      pairedA.round.id,
      pairedB.round.id,
      pairedC.round.id,
    ]);
    await fixtures.pairing(t.tournament.id, [alone.round.id]);
    const admin = await fixtures.player({ isPlatformAdmin: true });
    const stranger = await fixtures.player();
    const entrants = [pairedA, pairedB, pairedC, alone, ungrouped];

    const { fromEvent, fromRounds } = await accessByBothPaths(
      [...entrants.map((entrant) => entrant.player.id), admin.id, stranger.id],
      { kind: "tournament", id: t.tournament.id },
      entrants.map((entrant) => entrant.round.id),
    );

    expect(fromEvent).toEqual(fromRounds);
  });

  it("in a Tournament with no Pairings", async () => {
    const t = await fixtures.tournament();
    const first = await fixtures.tournamentPlayer(t);
    const second = await fixtures.tournamentPlayer(t);
    const admin = await fixtures.player({ isPlatformAdmin: true });
    const stranger = await fixtures.player();

    const { fromEvent, fromRounds } = await accessByBothPaths(
      [first.player.id, second.player.id, admin.id, stranger.id],
      { kind: "tournament", id: t.tournament.id },
      [first.round.id, second.round.id],
    );

    expect(fromEvent).toEqual(fromRounds);
  });

  it("in a Match its creator plays", async () => {
    const { match, players } = await fixtures.match(3);
    const admin = await fixtures.player({ isPlatformAdmin: true });
    const stranger = await fixtures.player();

    const { fromEvent, fromRounds } = await accessByBothPaths(
      [...players.map((player) => player.player.id), admin.id, stranger.id],
      { kind: "match", id: match.id },
      players.map((player) => player.round.id),
    );

    expect(fromEvent).toEqual(fromRounds);
  });

  it("in a Match its creator doesn't play", async () => {
    const { match, creator, players } = await fixtures.match(2, {
      creatorPlays: false,
    });
    const admin = await fixtures.player({ isPlatformAdmin: true });
    const stranger = await fixtures.player();

    const { fromEvent, fromRounds } = await accessByBothPaths(
      [
        creator.id,
        ...players.map((player) => player.player.id),
        admin.id,
        stranger.id,
      ],
      { kind: "match", id: match.id },
      players.map((player) => player.round.id),
    );

    expect(fromEvent).toEqual(fromRounds);
  });
});
