import { describe, expect, it } from "vitest";

import { createFixtures } from "@/test/fixtures";
import { getScorecardImportPlayers } from "../server";
import { scorecardImportHarness, strokesOf } from "./scorecard-import-fixtures";

describe("Round Scorecard Import", () => {
  const fixtures = createFixtures();
  const { importAs, parseImage } = scorecardImportHarness();

  it("lets a Pairing mate import their Pairing's Rounds", async () => {
    const t = await fixtures.tournament();
    const marker = await fixtures.tournamentPlayer(t);
    const mate = await fixtures.tournamentPlayer(t);
    await fixtures.pairing(t.tournament.id, [marker.round.id, mate.round.id]);

    const result = await importAs(
      marker.player.id,
      { kind: "tournament", id: t.tournament.id },
      [marker.round.id, mate.round.id],
    );

    expect(result).toEqual({
      ok: true,
      redirectPath: `/tournaments/${t.tournament.id}?tab=rounds`,
    });
    expect(await strokesOf(marker.round.id)).toBe(18);
    expect(await strokesOf(mate.round.id)).toBe(18);
  });

  it("reports an Event that doesn't exist", async () => {
    const player = await fixtures.player();

    expect(
      await importAs(player.id, { kind: "tournament", id: 999_999 }, [1]),
    ).toEqual({ ok: false, error: "Tournament not found." });
    expect(
      await importAs(player.id, { kind: "match", id: 999_999 }, [1]),
    ).toEqual({ ok: false, error: "Match not found." });
  });

  it("refuses before parsing, writing nothing, when a Round is outside the uploader's Pairing", async () => {
    const t = await fixtures.tournament();
    const marker = await fixtures.tournamentPlayer(t);
    const mate = await fixtures.tournamentPlayer(t);
    const outsider = await fixtures.tournamentPlayer(t);
    await fixtures.pairing(t.tournament.id, [marker.round.id, mate.round.id]);
    await fixtures.pairing(t.tournament.id, [outsider.round.id]);

    const result = await importAs(
      marker.player.id,
      { kind: "tournament", id: t.tournament.id },
      [marker.round.id, mate.round.id, outsider.round.id],
    );

    expect(result).toEqual({ ok: false, error: "Round not found." });
    expect(parseImage).not.toHaveBeenCalled();
    expect(await strokesOf(marker.round.id)).toBe(0);
    expect(await strokesOf(mate.round.id)).toBe(0);
    expect(await strokesOf(outsider.round.id)).toBe(0);
  });

  it("lets a Match creator who isn't playing import the Match's Rounds", async () => {
    const { match, creator, players } = await fixtures.match(2, {
      creatorPlays: false,
    });
    const roundIds = players.map((player) => player.round.id);

    const result = await importAs(
      creator.id,
      { kind: "match", id: match.id },
      roundIds,
    );

    expect(result).toEqual({
      ok: true,
      redirectPath: `/matches/${match.id}?tab=rounds`,
    });
    for (const roundId of roundIds) {
      expect(await strokesOf(roundId)).toBe(18);
    }
  });

  it.each([
    ["tournament", "Tournament not found."],
    ["match", "Match not found."],
  ] as const)("reports a missing %s", async (kind, error) => {
    const t = await fixtures.tournament();
    const entrant = await fixtures.tournamentPlayer(t);

    const result = await importAs(
      entrant.player.id,
      { kind, id: 2 ** 31 - 1 },
      [entrant.round.id],
    );

    expect(result).toEqual({ ok: false, error });
  });

  it("refuses a Round from another Tournament", async () => {
    const t = await fixtures.tournament();
    const other = await fixtures.tournament();
    const marker = await fixtures.tournamentPlayer(t);
    const stranger = await fixtures.tournamentPlayer(other);

    const result = await importAs(
      marker.player.id,
      { kind: "tournament", id: t.tournament.id },
      [marker.round.id, stranger.round.id],
    );

    expect(result).toEqual({
      ok: false,
      error: "Selected players do not belong to this event.",
    });
    expect(await strokesOf(stranger.round.id)).toBe(0);
  });

  it("refuses a Round from another Match", async () => {
    const { match, creator, players } = await fixtures.match(2);
    const other = await fixtures.match(2);

    const result = await importAs(creator.id, { kind: "match", id: match.id }, [
      players[0].round.id,
      other.players[1].round.id,
    ]);

    expect(result).toEqual({
      ok: false,
      error: "Selected players do not belong to this event.",
    });
    expect(await strokesOf(other.players[1].round.id)).toBe(0);
  });

  describe("players offered", () => {
    async function pairedTournament() {
      const t = await fixtures.tournament();
      const entrants = [
        await fixtures.tournamentPlayer(t),
        await fixtures.tournamentPlayer(t),
        await fixtures.tournamentPlayer(t),
      ];
      const eventRounds = entrants.map(({ player, round }) => ({
        id: round.id,
        playerId: player.id,
        firstName: player.firstName,
        lastName: player.lastName,
        username: `user-${round.id}`,
        image: `https://example.com/${round.id}.png`,
      }));
      return { t, entrants, eventRounds };
    }

    it("offers a Pairing mate their Pairing's Rounds only", async () => {
      const { t, entrants, eventRounds } = await pairedTournament();
      const [marker, mate] = entrants;
      await fixtures.pairing(t.tournament.id, [marker.round.id, mate.round.id]);

      expect(
        await getScorecardImportPlayers(
          marker.player.id,
          "tournament",
          t.tournament.id,
          eventRounds,
        ),
      ).toEqual(
        eventRounds
          .slice(0, 2)
          .map(({ id, ...player }) => ({ roundId: id, ...player })),
      );
    });

    it("offers a player in no Pairing nothing", async () => {
      const { t, entrants, eventRounds } = await pairedTournament();

      expect(
        await getScorecardImportPlayers(
          entrants[0].player.id,
          "tournament",
          t.tournament.id,
          eventRounds,
        ),
      ).toBeNull();
    });
  });
});
