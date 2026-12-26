import { beforeEach, describe, expect, it } from "vitest";
import { getTournamentRounds } from "@/modules/rounds/server";
import * as tournaments from "@/modules/tournaments/server";
import { createFixtures } from "@/test/fixtures";

describe("Tournament Skins", () => {
  const fixtures = createFixtures();
  let admin: Awaited<ReturnType<typeof fixtures.player>>;

  async function tournamentRounds(id: number) {
    return (await getTournamentRounds(id)).rounds;
  }

  async function playsSkins(tournamentId: number) {
    return Object.fromEntries(
      (await tournamentRounds(tournamentId)).map((r) => [
        r.id,
        r.playsTournamentSkins,
      ]),
    );
  }

  async function sitOut(roundId: number) {
    expect(
      await tournaments.choosePlaysTournamentSkins(admin.id, {
        roundId,
        playsTournamentSkins: false,
      }),
    ).toEqual({ ok: true });
  }

  beforeEach(async () => {
    admin = await fixtures.player({ platformAdmin: true });
  });

  it("has a new Player play by default", async () => {
    const t = await fixtures.tournament();
    const { player } = await fixtures.tournamentPlayer(t);

    expect(await tournamentRounds(t.tournament.id)).toEqual([
      expect.objectContaining({
        playerId: player.id,
        playsTournamentSkins: true,
      }),
    ]);
  });

  it("returns a Player who sits out as not playing, and only them", async () => {
    const t = await fixtures.tournament();
    const out = await fixtures.tournamentPlayer(t);
    const playing = await fixtures.tournamentPlayer(t);
    await sitOut(out.round.id);

    const read = await tournaments.getTournamentById(t.tournament.id);
    const playsById = Object.fromEntries(
      (read?.rounds ?? []).map((r) => [r.playerId, r.playsTournamentSkins]),
    );
    expect(playsById).toEqual({
      [out.player.id]: false,
      [playing.player.id]: true,
    });
  });

  it("lists every Player with their choice, Guests included, by name", async () => {
    const t = await fixtures.tournament();
    const member = await fixtures.tournamentPlayer(
      t,
      await fixtures.player({ firstName: "Zed", lastName: "Adams" }),
    );
    await fixtures.clubMember(t.club.id, member.player.id);
    const guest = await fixtures.tournamentPlayer(
      t,
      await fixtures.player({ firstName: "Amy", lastName: "Young" }),
    );
    await sitOut(guest.round.id);

    expect(
      await tournaments.getTournamentSkinsPlayers(t.tournament.id),
    ).toMatchObject([
      { roundId: guest.round.id, isGuest: true, playsTournamentSkins: false },
      {
        roundId: member.round.id,
        isGuest: false,
        playsTournamentSkins: true,
      },
    ]);
  });

  it("lists no one for a missing Tournament", async () => {
    expect(await tournaments.getTournamentSkinsPlayers(2_000_000_000)).toEqual(
      [],
    );
  });

  it("turns a Player off and back on", async () => {
    const t = await fixtures.tournament();
    const { round } = await fixtures.tournamentPlayer(t);

    await sitOut(round.id);
    expect(await playsSkins(t.tournament.id)).toEqual({ [round.id]: false });

    expect(
      await tournaments.choosePlaysTournamentSkins(admin.id, {
        roundId: round.id,
        playsTournamentSkins: true,
      }),
    ).toEqual({ ok: true });
    expect(await playsSkins(t.tournament.id)).toEqual({ [round.id]: true });
  });

  it("leaves the same Player's Round in another Tournament playing", async () => {
    const first = await fixtures.tournament();
    const second = await fixtures.tournament();
    const { player, round } = await fixtures.tournamentPlayer(first);
    const other = await fixtures.tournamentPlayer(second, player);

    await sitOut(round.id);

    expect(await playsSkins(second.tournament.id)).toEqual({
      [other.round.id]: true,
    });
  });

  it("refuses a Player who isn't a Platform Admin", async () => {
    const t = await fixtures.tournament();
    const { player, round } = await fixtures.tournamentPlayer(t);

    expect(
      await tournaments.choosePlaysTournamentSkins(player.id, {
        roundId: round.id,
        playsTournamentSkins: false,
      }),
    ).toEqual({
      ok: false,
      error: "Only admins can choose who plays Tournament Skins.",
    });
    expect(await playsSkins(t.tournament.id)).toEqual({ [round.id]: true });
  });

  it("refuses a Round that doesn't exist", async () => {
    expect(
      await tournaments.choosePlaysTournamentSkins(admin.id, {
        roundId: 2_000_000_000,
        playsTournamentSkins: false,
      }),
    ).toEqual({ ok: false, error: "Player's round not found." });
  });

  it("refuses a Round outside a Tournament", async () => {
    const {
      players: [{ round: matchRound }],
    } = await fixtures.match(1);

    expect(
      await tournaments.choosePlaysTournamentSkins(admin.id, {
        roundId: matchRound.id,
        playsTournamentSkins: false,
      }),
    ).toEqual({ ok: false, error: "That Round isn't in a Tournament." });
  });
});
