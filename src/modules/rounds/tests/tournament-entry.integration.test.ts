import { describe, expect, it } from "vitest";

import { parseDateOnly } from "@/lib/dates";
import { createFixtures } from "@/test/fixtures";
import * as rounds from "../server";
import { withRoundFixtures } from "./round-fixtures";

const UPCOMING_DATE = "2099-06-01";
const TODAY = parseDateOnly("2030-06-15");

describe("Tournament entry", () => {
  const fixtures = withRoundFixtures(createFixtures());
  const { clubMemberOf } = fixtures;

  async function upcomingTournament(date = UPCOMING_DATE) {
    return fixtures.tournament({ date });
  }

  describe("join Tournament", () => {
    it("enters a Club Member in their Club's Tournament with no form", async () => {
      const t = await upcomingTournament();
      const player = await clubMemberOf(t);

      const result = await rounds.joinTournament(
        player.id,
        t.tournament.id,
        TODAY,
      );

      if (!result.ok) throw new Error(result.error);
      expect(await rounds.getRoundById(result.roundId)).toMatchObject({
        playerId: player.id,
        tournamentId: t.tournament.id,
        courseId: t.course.id,
        date: t.tournament.date,
      });
    });

    it("refuses a Player who isn't a Club Member", async () => {
      const t = await upcomingTournament();
      const player = await fixtures.player();

      expect(
        await rounds.joinTournament(player.id, t.tournament.id, TODAY),
      ).toEqual({
        ok: false,
        error:
          "Only Club Members can join this Tournament. Ask a Platform Admin to add you.",
      });
    });

    it("reports a Tournament that doesn't exist", async () => {
      const player = await fixtures.player();

      expect(await rounds.joinTournament(player.id, 999_999, TODAY)).toEqual({
        ok: false,
        error: "Tournament not found.",
      });
    });
  });

  describe("is Tournament joinable", () => {
    it("is open to a Club Member with no Round, up to and including the day", async () => {
      const upcoming = await upcomingTournament();
      const today = await upcomingTournament("2030-06-15");
      const member = await clubMemberOf(upcoming);
      await fixtures.clubMember(today.club.id, member.id);

      expect(
        await rounds.isTournamentJoinable(
          member.id,
          upcoming.tournament.id,
          TODAY,
        ),
      ).toBe(true);
      expect(
        await rounds.isTournamentJoinable(
          member.id,
          today.tournament.id,
          TODAY,
        ),
      ).toBe(true);
    });

    it("is closed once the Club Member has a Round in it", async () => {
      const t = await upcomingTournament();
      const member = await clubMemberOf(t);
      await rounds.joinTournament(member.id, t.tournament.id, TODAY);

      expect(
        await rounds.isTournamentJoinable(member.id, t.tournament.id, TODAY),
      ).toBe(false);
    });

    it("is closed after the Tournament's day", async () => {
      const t = await fixtures.tournament({ date: "2030-06-14" });
      const member = await clubMemberOf(t);

      expect(
        await rounds.isTournamentJoinable(member.id, t.tournament.id, TODAY),
      ).toBe(false);
    });

    it("is closed to a Player who isn't a Club Member", async () => {
      const t = await upcomingTournament();
      const player = await fixtures.player();

      expect(
        await rounds.isTournamentJoinable(player.id, t.tournament.id, TODAY),
      ).toBe(false);
    });

    it("is closed for a Tournament that doesn't exist", async () => {
      const player = await fixtures.player();

      expect(await rounds.isTournamentJoinable(player.id, 999_999, TODAY)).toBe(
        false,
      );
    });
  });
});
