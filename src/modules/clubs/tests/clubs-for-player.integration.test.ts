import { describe, expect, it } from "vitest";

import { createFixtures } from "@/test/fixtures";
import { getClubsForPlayer } from "../server";

describe("A Player's Clubs", () => {
  const fixtures = createFixtures();

  it("are the ones they are a Club Member of, not ones they were a Guest in", async () => {
    const player = await fixtures.player();
    const club = await fixtures.club();
    await fixtures.clubMember(club.id, player.id);
    await fixtures.tournamentPlayer(await fixtures.tournament(), player);

    expect(await getClubsForPlayer(player.id)).toEqual([
      {
        id: club.id,
        handle: club.handle,
        name: club.name,
        logo: null,
      },
    ]);
  });
});
