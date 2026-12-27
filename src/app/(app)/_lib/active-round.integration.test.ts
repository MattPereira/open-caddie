import { describe, expect, it } from "vitest";

import { parseDateOnly } from "@/lib/dates";
import { createFixtures } from "@/test/fixtures";
import { getHomeActiveRound } from "./active-round";

const TODAY = "2026-06-15";

describe("Home's active Round", () => {
  const fixtures = createFixtures();

  async function activeFor(playerId: string, today = TODAY) {
    return getHomeActiveRound(playerId, parseDateOnly(today));
  }

  it("is none when the Player has no Round to play", async () => {
    const player = await fixtures.player();

    expect(await activeFor(player.id)).toBeNull();
  });

  it("is none when the Player's Round today is complete", async () => {
    const {
      players: [{ player, round }],
    } = await fixtures.match(1, { date: TODAY });
    await fixtures.scores(
      round.id,
      Array.from({ length: 18 }, (_, index) => ({
        hole: index + 1,
        strokes: 4,
      })),
    );

    expect(await activeFor(player.id)).toBeNull();
  });

  it("keeps the date of an unfinished Round from two days ago", async () => {
    const {
      players: [{ player }],
    } = await fixtures.match(1, { date: "2026-06-13" });

    expect(await activeFor(player.id)).toMatchObject({ date: "2026-06-13" });
  });

  it("links a Tournament Round to its Tournament and its play page", async () => {
    const t = await fixtures.tournament({ date: TODAY });
    const { player, round } = await fixtures.tournamentPlayer(t);

    expect(await activeFor(player.id)).toMatchObject({
      event: { kind: "tournament", id: t.tournament.id },
      href: `/tournaments/${t.tournament.id}`,
      playHref: `/rounds/${round.id}/play`,
      date: TODAY,
      courseName: t.course.name,
    });
  });

  it("links a Match Round to its Match", async () => {
    const {
      match,
      players: [{ player }],
    } = await fixtures.match(1, { date: TODAY });

    expect(await activeFor(player.id)).toMatchObject({
      event: { kind: "match", id: match.id },
      href: `/matches/${match.id}`,
    });
  });

  it("carries an unstarted Round with nothing recorded", async () => {
    const {
      players: [{ player, round }],
    } = await fixtures.match(1, { date: TODAY });

    expect(await activeFor(player.id)).toMatchObject({
      round: { id: round.id, recordedStrokesCount: 0 },
    });
  });

  it("carries the scores recorded so far, whichever holes they are on", async () => {
    const {
      players: [{ player, round }],
    } = await fixtures.match(1, { date: TODAY });
    await fixtures.scores(round.id, [
      { hole: 1, strokes: 5 },
      { hole: 2, strokes: 4 },
      { hole: 5, strokes: 3 },
    ]);

    expect(await activeFor(player.id)).toMatchObject({
      round: { id: round.id, recordedStrokesCount: 3, totalStrokes: 12 },
    });
  });
});
