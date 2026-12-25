import { describe, expect, it } from "vitest";

import { createFixtures } from "@/test/fixtures";
import { getPlayedEventsForPlayer } from "../server";

describe("Played Events", () => {
  const fixtures = createFixtures();

  it("names the Tournament or Match of each of the Player's Rounds", async () => {
    const { match, creator } = await fixtures.match(2);
    const t = await fixtures.tournament();
    await fixtures.tournamentPlayer(t, creator);
    await fixtures.tournamentPlayer(await fixtures.tournament());
    await fixtures.casualRound({ playerId: creator.id });

    const played = await getPlayedEventsForPlayer(creator.id);

    expect(played).toHaveLength(3);
    expect(played).toEqual(
      expect.arrayContaining([
        { tournamentId: null, matchId: match.id },
        { tournamentId: t.tournament.id, matchId: null },
        { tournamentId: null, matchId: null },
      ]),
    );
  });
});
