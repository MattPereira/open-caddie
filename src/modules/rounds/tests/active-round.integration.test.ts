import { describe, expect, it } from "vitest";

import { createFixtures } from "@/test/fixtures";
import { getActiveRoundForPlayer } from "../server";
import { withRoundFixtures } from "./round-fixtures";

describe("Active Round", () => {
  const fixtures = withRoundFixtures(createFixtures());

  it("is the player's most recently created incomplete Round, with its Tournament's Season", async () => {
    const { course, tee } = await fixtures.course();
    const player = await fixtures.player();
    const casual = (date: string) =>
      fixtures.casualRound({
        playerId: player.id,
        courseHandle: course.handle,
        teeId: tee.id,
        date,
      });
    // Created first but dated after the Tournament: creation order wins.
    await casual("2026-03-01");
    const t = await fixtures.tournament();
    const { round: tournamentRound } = await fixtures.tournamentPlayer(
      t,
      player,
    );
    await fixtures.completeCard((await casual("2026-02-01")).id, 80);
    await fixtures.tournamentPlayer(t);

    expect(await getActiveRoundForPlayer(player.id)).toMatchObject({
      roundId: tournamentRound.id,
      tournamentId: t.tournament.id,
      tournamentSeason: 1,
      courseHandle: t.course.handle,
      isComplete: false,
    });
  });

  it("can be a casual Round, with no Tournament or Season", async () => {
    const round = await fixtures.casualRound();

    expect(await getActiveRoundForPlayer(round.playerId)).toMatchObject({
      roundId: round.id,
      tournamentId: null,
      tournamentSeason: null,
      isComplete: false,
    });
  });

  it("is undefined when every Round of the player's is complete", async () => {
    const round = await fixtures.casualRound();
    await fixtures.completeCard(round.id, 80);

    expect(await getActiveRoundForPlayer(round.playerId)).toBeUndefined();
  });
});
