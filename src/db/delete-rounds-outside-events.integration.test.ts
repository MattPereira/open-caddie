import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

import { db } from "@/db";
import { rounds } from "@/db/schema";
import { rolledBack } from "@/test/db/rollback";
import { createFixtures } from "@/test/fixtures";
import { getRoundById } from "@/modules/rounds/server";

const migration = readFile(
  new URL(
    "./migrations/0043_delete_rounds_outside_events.sql",
    import.meta.url,
  ),
  "utf8",
);

async function roundIdsAfterMigratingTwice() {
  const statement = await migration;
  return rolledBack(async (tx) => {
    await tx.execute(statement);
    await tx.execute(statement);
    const rows = await tx.select({ id: rounds.id }).from(rounds);
    return rows.map((row) => row.id);
  });
}

describe("Delete Rounds outside Events", () => {
  const fixtures = createFixtures();

  async function roundOutsideEvent() {
    const [{ course, tee }, player] = await Promise.all([
      fixtures.course(),
      fixtures.player(),
    ]);
    // oxlint-disable-next-line local/round-table-writes
    const [row] = await db
      .insert(rounds)
      .values({
        playerId: player.id,
        courseId: course.id,
        teeId: tee.id,
        date: new Date("2026-01-01T00:00:00.000Z"),
      })
      .returning({ id: rounds.id });
    return row.id;
  }

  it("deletes a Round outside an Event with no scorecard", async () => {
    const round = await roundOutsideEvent();

    expect(await roundIdsAfterMigratingTwice()).not.toContain(round);
  });

  it("deletes a Round outside an Event whose scorecard is blank", async () => {
    const round = await roundOutsideEvent();
    await fixtures.scores(round, [{ hole: 1, strokes: null, putts: null }]);

    expect(await roundIdsAfterMigratingTwice()).not.toContain(round);
  });

  it("keeps an empty Tournament Round", async () => {
    const { round } = await fixtures.tournamentPlayer(
      await fixtures.tournament(),
    );

    expect(await roundIdsAfterMigratingTwice()).toContain(round.id);
  });

  it("keeps an empty Match Round", async () => {
    const { players } = await fixtures.match(1);

    expect(await roundIdsAfterMigratingTwice()).toContain(players[0].round.id);
  });

  it("keeps a Round outside an Event that has strokes", async () => {
    const round = await roundOutsideEvent();
    await fixtures.scores(round, [{ hole: 1, strokes: 4 }]);

    expect(await roundIdsAfterMigratingTwice()).toContain(round);
  });

  it("keeps a Round outside an Event that has putts", async () => {
    const round = await roundOutsideEvent();
    await fixtures.scores(round, [{ hole: 1, strokes: null, putts: 2 }]);

    expect(await roundIdsAfterMigratingTwice()).toContain(round);
  });

  it("keeps a Round outside an Event that has a Greenie", async () => {
    const round = await roundOutsideEvent();
    await fixtures.greenie(round, 3, { feet: 6, inches: 0 });

    expect(await roundIdsAfterMigratingTwice()).toContain(round);
  });

  it("reads no Round outside an Event, so none is left to read", async () => {
    expect(await getRoundById(await roundOutsideEvent())).toBeUndefined();
  });
});
