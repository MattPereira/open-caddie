import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

import { db, type Transaction } from "@/db";
import { roundScores, rounds } from "@/db/schema";
import { rolledBack } from "@/test/db/rollback";
import { getRoundById } from "@/modules/rounds/server";
import { createFixtures } from "@/test/fixtures";

const migration = readFile(
  new URL(
    "./migrations/0043_delete_empty_rounds_without_an_event.sql",
    import.meta.url,
  ),
  "utf8",
);

describe("Deleting empty Rounds without an Event", () => {
  const fixtures = createFixtures();

  async function roundWithoutAnEvent() {
    const [{ course, tee }, player] = await Promise.all([
      fixtures.course(),
      fixtures.player(),
    ]);
    return async (tx: Transaction) => {
      // oxlint-disable-next-line local/round-table-writes -- no module write makes a Round without an Event any more
      const [row] = await tx
        .insert(rounds)
        .values({
          playerId: player.id,
          courseId: course.id,
          teeId: tee.id,
          date: new Date("2026-01-01T00:00:00Z"),
        })
        .returning({ id: rounds.id });
      return row.id;
    };
  }

  async function migrateTwice(
    setUp: (tx: Transaction) => Promise<number[]> = async () => [],
  ) {
    const statement = await migration;
    return rolledBack(async (tx) => {
      const ids = await setUp(tx);
      const run = async () => (await tx.execute(statement)).rowCount ?? 0;
      const deleted = [await run(), await run()];
      const remaining = new Set(
        (await tx.select({ id: rounds.id }).from(rounds)).map((row) => row.id),
      );
      return { ids, deleted, remaining };
    });
  }

  it("deletes an empty Round with no Event, and nothing the second time", async () => {
    const insert = await roundWithoutAnEvent();

    const { ids, deleted, remaining } = await migrateTwice(async (tx) => [
      await insert(tx),
    ]);

    expect(deleted).toEqual([1, 0]);
    expect(remaining.has(ids[0])).toBe(false);
  });

  it("keeps a Round with no Event that has scores", async () => {
    const insert = await roundWithoutAnEvent();

    const { ids, deleted, remaining } = await migrateTwice(async (tx) => {
      const id = await insert(tx);
      // oxlint-disable-next-line local/round-table-writes -- scores a Round without an Event, which only this raw insert can make
      await tx
        .insert(roundScores)
        .values({ roundId: id, hole: 1, strokes: 4, putts: null });
      return [id];
    });

    expect(deleted).toEqual([0, 0]);
    expect(remaining.has(ids[0])).toBe(true);
  });

  it("keeps an empty Tournament Round", async () => {
    const { round } = await fixtures.tournamentPlayer(
      await fixtures.tournament(),
    );

    const { deleted, remaining } = await migrateTwice();

    expect(deleted).toEqual([0, 0]);
    expect(remaining.has(round.id)).toBe(true);
  });

  it("keeps an empty Match Round", async () => {
    const {
      players: [{ round }],
    } = await fixtures.match(1);

    const { deleted, remaining } = await migrateTwice();

    expect(deleted).toEqual([0, 0]);
    expect(remaining.has(round.id)).toBe(true);
  });

  it("ships because Rounds are read as Tournament or Match Rounds only", async () => {
    const insert = await roundWithoutAnEvent();
    const stray = await db.transaction(insert);

    await expect(getRoundById(stray)).rejects.toThrow("Expected Round's Event");
  });
});
