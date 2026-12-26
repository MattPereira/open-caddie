import { readFile } from "node:fs/promises";
import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { type Transaction } from "@/db";
import { rounds } from "@/db/schema";
import { rolledBack } from "@/test/db/rollback";
import { createFixtures } from "@/test/fixtures";

const migration = readFile(
  new URL("./migrations/0044_rounds_have_an_event.sql", import.meta.url),
  "utf8",
);

async function failure(work: Promise<unknown>) {
  const error = await work.then(
    () => undefined,
    (e: unknown) => e,
  );
  if (!(error instanceof Error)) throw new Error("Expected it to fail");
  const cause = error.cause instanceof Error ? error.cause : error;
  return {
    message: cause.message,
    constraint: (cause as { constraint?: string }).constraint,
  };
}

async function hasEventCheck(tx: Transaction) {
  const { rows } = await tx.execute(sql`
    SELECT 1 FROM pg_constraint WHERE conname = 'rounds_has_event_check'
  `);
  return rows.length > 0;
}

async function dropEventCheck(tx: Transaction) {
  await tx.execute(
    sql`ALTER TABLE "rounds" DROP CONSTRAINT "rounds_has_event_check"`,
  );
}

describe("Every Round has an Event", () => {
  const fixtures = createFixtures();

  async function roundValues() {
    const [{ course, tee }, player] = await Promise.all([
      fixtures.course(),
      fixtures.player(),
    ]);
    return {
      playerId: player.id,
      courseId: course.id,
      teeId: tee.id,
      date: new Date("2026-01-01T00:00:00Z"),
    };
  }

  it("refuses a Round with no Event", async () => {
    const values = await roundValues();

    const refused = await failure(
      rolledBack(async (tx) => {
        // oxlint-disable-next-line local/round-table-writes -- checks the database refuses what no module write makes
        await tx.insert(rounds).values(values);
      }),
    );

    expect(refused.constraint).toBe("rounds_has_event_check");
  });

  it("refuses a Round with both a Tournament and a Match", async () => {
    const [values, { tournament }, { match }] = await Promise.all([
      roundValues(),
      fixtures.tournament(),
      fixtures.match(1),
    ]);

    const refused = await failure(
      rolledBack(async (tx) => {
        // oxlint-disable-next-line local/round-table-writes -- checks the database refuses what no module write makes
        await tx.insert(rounds).values({
          ...values,
          tournamentId: tournament.id,
          matchId: match.id,
        });
      }),
    );

    expect(refused.constraint).toBe("rounds_single_event_check");
  });

  it("refuses taking a Round's Event away", async () => {
    const { round } = await fixtures.tournamentPlayer(
      await fixtures.tournament(),
    );

    const refused = await failure(
      rolledBack(async (tx) => {
        // oxlint-disable-next-line local/round-table-writes -- checks the database refuses what no module write makes
        await tx
          .update(rounds)
          .set({ tournamentId: null })
          .where(eq(rounds.id, round.id));
      }),
    );

    expect(refused.constraint).toBe("rounds_has_event_check");
  });

  it("adds the check over a Match Round", async () => {
    const {
      players: [{ round }],
    } = await fixtures.match(1);

    const { added, kept } = await rolledBack(async (tx) => {
      await dropEventCheck(tx);
      await tx.execute(await migration);
      const kept = await tx
        .select({ id: rounds.id })
        .from(rounds)
        .where(eq(rounds.id, round.id));
      return { added: await hasEventCheck(tx), kept };
    });

    expect(added).toBe(true);
    expect(kept).toEqual([{ id: round.id }]);
  });

  it("adds the check over a Tournament Round", async () => {
    const { round } = await fixtures.tournamentPlayer(
      await fixtures.tournament(),
    );

    const { before, after, kept } = await rolledBack(async (tx) => {
      await dropEventCheck(tx);
      const before = await hasEventCheck(tx);
      await tx.execute(await migration);
      const kept = await tx
        .select({ id: rounds.id })
        .from(rounds)
        .where(eq(rounds.id, round.id));
      return { before, after: await hasEventCheck(tx), kept };
    });

    expect([before, after]).toEqual([false, true]);
    expect(kept).toEqual([{ id: round.id }]);
  });

  it("stops and names each Round with no Event, deleting nothing", async () => {
    const values = await roundValues();
    const statement = await migration;

    const { ids, stopped, remaining } = await rolledBack(async (tx) => {
      await dropEventCheck(tx);
      // oxlint-disable-next-line local/round-table-writes -- Rounds with no Event, as ones left over in production would be
      const inserted = await tx
        .insert(rounds)
        .values([values, values])
        .returning({ id: rounds.id });
      const ids = inserted.map((row) => row.id);
      const stopped = await failure(
        tx.transaction(async (savepoint) => {
          await savepoint.execute(statement);
        }),
      );
      const remaining = (await tx.select({ id: rounds.id }).from(rounds)).map(
        (row) => row.id,
      );
      return { ids, stopped, remaining };
    });

    expect(stopped.message).toBe(
      `Rounds with no Event remain: ${ids.join(", ")}. Give each a Tournament or a Match, or delete it, then migrate again.`,
    );
    expect(remaining).toEqual(expect.arrayContaining(ids));
  });
});
