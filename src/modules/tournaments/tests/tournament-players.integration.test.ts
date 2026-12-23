import { beforeEach, describe, expect, it } from "vitest";
import { getClubMemberIds } from "@/modules/clubs/server";
import { getTournamentRounds } from "@/modules/rounds/server";
import * as tournaments from "@/modules/tournaments/server";
import { createFixtures } from "@/test/fixtures";

describe("Tournament Players", () => {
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
    ).toEqual({ ok: true, id: roundId });
  }

  beforeEach(async () => {
    admin = await fixtures.player({ isPlatformAdmin: true });
  });

  describe("Tournament Skins", () => {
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
      expect(
        await tournaments.getTournamentSkinsPlayers(2_000_000_000),
      ).toEqual([]);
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
      ).toEqual({ ok: true, id: round.id });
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
      const casual = await fixtures.casualRound();

      expect(
        await tournaments.choosePlaysTournamentSkins(admin.id, {
          roundId: casual.id,
          playsTournamentSkins: false,
        }),
      ).toEqual({ ok: false, error: "That Round isn't in a Tournament." });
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

    it("adds a Guest to a past Tournament without making them a Club Member", async () => {
      const t = await fixtures.tournament({ date: "2020-01-01" });
      const guest = await fixtures.player();

      expect(
        await tournaments.addPlayersToTournament(admin.id, {
          tournamentId: t.tournament.id,
          playerIds: [guest.id],
        }),
      ).toEqual({ ok: true, added: 1 });

      expect(
        (await tournamentRounds(t.tournament.id)).map((r) => r.playerId),
      ).toEqual([guest.id]);
      expect((await getClubMemberIds(t.club.id)).has(guest.id)).toBe(false);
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

  const named = (firstName: string, lastName: string) =>
    fixtures.player({ firstName, lastName });

  describe("addable players", () => {
    it("lists players without a Round in the Tournament, by name", async () => {
      const t = await fixtures.tournament();
      const entered = await fixtures.tournamentPlayer(t);
      const elsewhere = await fixtures.tournamentPlayer(
        await fixtures.tournament(),
      );
      const zed = await named("Zed", "Adams");
      const amy = await named("Amy", "Young");

      const addable = await tournaments.getAddablePlayersForTournament(
        t.tournament.id,
      );
      const ids = addable.map((player) => player.id);

      expect(ids).not.toContain(entered.player.id);
      expect(ids).toContain(elsewhere.player.id);
      expect(ids.indexOf(amy.id)).toBeLessThan(ids.indexOf(zed.id));
    });

    it("marks players who aren't Club Members of the Tournament's Club as Guests", async () => {
      const t = await fixtures.tournament();
      const member = await fixtures.player();
      const guest = await fixtures.player();
      const otherClub = await fixtures.club();
      await fixtures.clubMember(t.club.id, member.id);
      await fixtures.clubMember(otherClub.id, guest.id);

      const addable = await tournaments.getAddablePlayersForTournament(
        t.tournament.id,
      );
      const isGuest = (id: string) =>
        addable.find((player) => player.id === id)?.isGuest;

      expect(isGuest(member.id)).toBe(false);
      expect(isGuest(guest.id)).toBe(true);
    });

    it("lists no one for a missing Tournament", async () => {
      await fixtures.player();

      expect(
        await tournaments.getAddablePlayersForTournament(2_000_000_000),
      ).toEqual([]);
    });
  });
});
