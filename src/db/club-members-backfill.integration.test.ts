import { readFile } from "node:fs/promises";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { db } from "@/db";
import { clubMembers } from "@/db/schema";
import { createFixtures } from "@/test/fixtures";

const backfill = readFile(
  new URL(
    "./migrations/0030_backfill_club_members_from_tournament_rounds.sql",
    import.meta.url,
  ),
  "utf8",
);

class Rollback extends Error {}

// Runs the migration twice inside a transaction and rolls it back, so the rows
// it would add to other tests' Clubs on this worker's database never commit.
async function backfillTwice() {
  const statement = await backfill;
  let result = {
    inserted: [] as number[],
    members: [] as (typeof clubMembers.$inferSelect)[],
  };
  await db
    .transaction(async (tx) => {
      const run = async () => (await tx.execute(statement)).rowCount ?? 0;
      const inserted = [await run(), await run()];
      result = { inserted, members: await tx.select().from(clubMembers) };
      throw new Rollback();
    })
    .catch((e: unknown) => {
      if (!(e instanceof Rollback)) throw e;
    });
  const findMember = (clubId: number, playerId: string) =>
    result.members.find(
      (row) => row.clubId === clubId && row.playerId === playerId,
    );
  return { inserted: result.inserted, findMember };
}

describe("Club Members backfill from Tournament Rounds", () => {
  const fixtures = createFixtures();

  it("makes every Player with a Round in a Club's Tournaments a Club Member, joined on their earliest Tournament date", async () => {
    const first = await fixtures.tournament({ date: "2025-03-01" });
    const later = await fixtures.tournament({
      club: first.club,
      on: first,
      date: "2025-05-01",
    });
    const elsewhere = await fixtures.tournament({ date: "2025-01-01" });
    const [player, admin] = await Promise.all([
      fixtures.player(),
      fixtures.player({ isPlatformAdmin: true }),
    ]);
    await fixtures.tournamentPlayer(later, player);
    await fixtures.tournamentPlayer(first, player);
    await fixtures.tournamentPlayer(elsewhere, player);
    await fixtures.tournamentPlayer(later, admin);

    const { findMember } = await backfillTwice();

    expect(findMember(first.club.id, player.id)?.joinedAt).toEqual(
      new Date("2025-03-01T00:00:00Z"),
    );
    expect(findMember(elsewhere.club.id, player.id)?.joinedAt).toEqual(
      new Date("2025-01-01T00:00:00Z"),
    );
    expect(findMember(first.club.id, admin.id)?.joinedAt).toEqual(
      new Date("2025-05-01T00:00:00Z"),
    );
  });

  it("keeps existing Club Members as they are and inserts nothing the second time", async () => {
    const t = await fixtures.tournament({ date: "2025-03-01" });
    const existing = await fixtures.player();
    await fixtures.clubMember(t.club.id, existing.id);
    await fixtures.tournamentPlayer(t, existing);
    const [before] = await db
      .select()
      .from(clubMembers)
      .where(eq(clubMembers.playerId, existing.id));

    const { inserted, findMember } = await backfillTwice();

    expect(inserted[1]).toBe(0);
    expect(findMember(t.club.id, existing.id)).toEqual(before);
  });
});
