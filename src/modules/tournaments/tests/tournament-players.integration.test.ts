import { beforeEach, describe, expect, it } from "vitest";
import { getTournamentRounds } from "@/modules/rounds/server";
import * as tournaments from "@/modules/tournaments/server";
import { createFixtures } from "@/test/fixtures";

describe("Tournament Players", () => {
  const fixtures = createFixtures();
  let admin: Awaited<ReturnType<typeof fixtures.player>>;

  async function tournamentRounds(id: number) {
    return (await getTournamentRounds(id)).rounds;
  }

  beforeEach(async () => {
    admin = await fixtures.player({ isPlatformAdmin: true });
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
