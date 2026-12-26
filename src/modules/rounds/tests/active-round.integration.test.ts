import { describe, expect, it } from "vitest";

import { parseDateOnly } from "@/lib/dates";
import { createFixtures } from "@/test/fixtures";
import { getActiveRoundForPlayer } from "../server";
import { withRoundFixtures } from "./round-fixtures";

const today = parseDateOnly("2026-06-15");

describe("Active Round", () => {
  const fixtures = withRoundFixtures(createFixtures());

  it("is the player's latest-dated incomplete Round, with its Tournament's Season", async () => {
    const { course, tee } = await fixtures.course();
    const player = await fixtures.player();
    const matchRound = (date: string) =>
      fixtures.matchRound({
        playerId: player.id,
        courseHandle: course.handle,
        teeId: tee.id,
        date,
      });
    await matchRound("2026-06-13");
    const t = await fixtures.tournament({ date: "2026-06-14" });
    const { round: tournamentRound } = await fixtures.tournamentPlayer(
      t,
      player,
    );
    await fixtures.completeCard((await matchRound("2026-06-15")).id, 80);
    await fixtures.tournamentPlayer(t);

    expect(await getActiveRoundForPlayer(player.id, today)).toMatchObject({
      roundId: tournamentRound.id,
      tournamentId: t.tournament.id,
      tournamentSeason: 1,
      courseHandle: t.course.handle,
      isComplete: false,
    });
  });

  it("is today's Round, not a future one created after it", async () => {
    const t = await fixtures.tournament({ date: "2026-06-15" });
    const player = await fixtures.player();
    const { round } = await fixtures.tournamentPlayer(t, player);
    const nextWeek = await fixtures.tournament({ date: "2026-06-22" });
    await fixtures.tournamentPlayer(nextWeek, player);

    expect(await getActiveRoundForPlayer(player.id, today)).toMatchObject({
      roundId: round.id,
    });
  });

  it("is today's Round, not an older one created after it", async () => {
    const { course, tee } = await fixtures.course();
    const player = await fixtures.player();
    const matchRound = (date: string) =>
      fixtures.matchRound({
        playerId: player.id,
        courseHandle: course.handle,
        teeId: tee.id,
        date,
      });
    const round = await matchRound("2026-06-15");
    await matchRound("2026-06-14");

    expect(await getActiveRoundForPlayer(player.id, today)).toMatchObject({
      roundId: round.id,
    });
  });

  it("is the Round already being scored, not one created later for the same day", async () => {
    const t = await fixtures.tournament({ date: "2026-06-15" });
    const player = await fixtures.player();
    const { round } = await fixtures.tournamentPlayer(t, player);
    await fixtures.scores(round.id, [{ hole: 1, strokes: 4 }]);
    await fixtures.matchRound({ playerId: player.id, date: "2026-06-15" });

    expect(await getActiveRoundForPlayer(player.id, today)).toMatchObject({
      roundId: round.id,
    });
  });

  it("is undefined when the only incomplete Round is in the future", async () => {
    const t = await fixtures.tournament({ date: "2026-06-16" });
    const player = await fixtures.player();
    await fixtures.tournamentPlayer(t, player);

    expect(await getActiveRoundForPlayer(player.id, today)).toBeUndefined();
  });

  it("can be from two days ago, but no older", async () => {
    const twoDaysAgo = await fixtures.matchRound({ date: "2026-06-13" });
    const threeDaysAgo = await fixtures.matchRound({ date: "2026-06-12" });

    expect(
      await getActiveRoundForPlayer(twoDaysAgo.playerId, today),
    ).toMatchObject({ roundId: twoDaysAgo.id });
    expect(
      await getActiveRoundForPlayer(threeDaysAgo.playerId, today),
    ).toBeUndefined();
  });

  it("can be a Match Round, with no Tournament or Season", async () => {
    const round = await fixtures.matchRound({ date: "2026-06-15" });

    expect(await getActiveRoundForPlayer(round.playerId, today)).toMatchObject({
      roundId: round.id,
      tournamentId: null,
      tournamentSeason: null,
      isComplete: false,
    });
  });

  it("is undefined when every Round of the player's is complete", async () => {
    const round = await fixtures.matchRound({ date: "2026-06-15" });
    await fixtures.completeCard(round.id, 80);

    expect(
      await getActiveRoundForPlayer(round.playerId, today),
    ).toBeUndefined();
  });
});
