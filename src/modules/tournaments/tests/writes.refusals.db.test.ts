import { beforeEach, describe, expect, it } from "vitest";

import { required } from "@/lib/required";
import * as tournaments from "@/modules/tournaments/server";
import { createFixtures } from "@/test/fixtures";

describe("Tournament writes refuse", () => {
  const fixtures = createFixtures();
  const missingId = 2_000_000_000;
  let adminId: string;

  type Tournament = Awaited<ReturnType<typeof fixtures.tournament>>;
  type Fields = { clubHandle: string; courseHandle: string; teeId: number };

  const fieldsOf = (t: Tournament): Fields => ({
    clubHandle: t.club.handle,
    courseHandle: t.course.handle,
    teeId: t.tee.id,
  });

  const writes = {
    create: (_: Tournament, fields: Fields) =>
      tournaments.createTournament(adminId, {
        ...fields,
        seasonId: null,
        startNextSeason: false,
        date: "2026-03-03",
      }),
    update: (t: Tournament, fields: Fields) =>
      tournaments.updateTournament(adminId, {
        ...fields,
        id: t.tournament.id,
        seasonId: required(t.tournament.seasonId, "season"),
        date: "2026-03-03",
      }),
  };

  beforeEach(async () => {
    adminId = await fixtures.admin();
  });

  describe.each(["create", "update"] as const)("on %s", (write) => {
    it("a club or course that does not exist", async () => {
      const t = await fixtures.tournament();
      const missing = {
        ok: false,
        error: "Selected club or course does not exist.",
      };

      expect(
        await writes[write](t, { ...fieldsOf(t), clubHandle: "no-such-club" }),
      ).toEqual(missing);
      expect(
        await writes[write](t, {
          ...fieldsOf(t),
          courseHandle: "no-such-course",
        }),
      ).toEqual(missing);
      expect(
        await tournaments.getTournamentById(t.tournament.id),
      ).toMatchObject(t.tournament);
    });

    it("another course's tee", async () => {
      const t = await fixtures.tournament();
      const other = await fixtures.course();

      expect(
        await writes[write](t, { ...fieldsOf(t), teeId: other.tee.id }),
      ).toEqual({
        ok: false,
        error: "Selected tee does not belong to this course.",
      });
    });
  });

  it("an update onto another Club's Season, changing nothing", async () => {
    const t = await fixtures.tournament();
    const other = await fixtures.tournament();

    expect(
      await tournaments.updateTournament(adminId, {
        ...fieldsOf(t),
        id: t.tournament.id,
        seasonId: required(other.tournament.seasonId, "season"),
        date: "2026-03-03",
      }),
    ).toEqual({
      ok: false,
      error: "Selected Season does not belong to this Club.",
    });
    expect(await tournaments.getTournamentById(t.tournament.id)).toMatchObject(
      t.tournament,
    );
  });

  it("to add players to a Tournament that does not exist", async () => {
    const player = await fixtures.player();

    expect(
      await tournaments.addPlayersToTournament(adminId, {
        tournamentId: missingId,
        playerIds: [player.id],
      }),
    ).toEqual({ ok: false, error: "Tournament not found." });
  });
});
