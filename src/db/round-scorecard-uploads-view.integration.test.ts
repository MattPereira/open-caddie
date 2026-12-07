import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { db } from "@/db";
import { roundScorecardImports } from "@/db/schema";
import { createFixtures } from "@/test/fixtures";

// Expand of #337: code deployed before the rename still reads and writes
// round_scorecard_uploads, now a view over round_scorecard_imports. Delete
// this file with the view, in the contract step.
describe("round_scorecard_uploads view", () => {
  const fixtures = createFixtures();

  it("writes through the old name land in round_scorecard_imports", async () => {
    const uploader = await fixtures.player();

    const inserted = await db.execute<{ id: number }>(sql`
      insert into round_scorecard_uploads (uploaded_by_player_id, image_url, status)
      values (${uploader.id}, 'https://example.com/card.jpg', 'parsed')
      returning id`);
    const id = inserted.rows[0].id;
    await db.execute(
      sql`update round_scorecard_uploads set status = 'failed', error = 'unreadable' where id = ${id}`,
    );

    const [row] = await db
      .select({
        uploadedByPlayerId: roundScorecardImports.uploadedByPlayerId,
        status: roundScorecardImports.status,
        error: roundScorecardImports.error,
      })
      .from(roundScorecardImports)
      .where(eq(roundScorecardImports.id, id));
    expect(row).toEqual({
      uploadedByPlayerId: uploader.id,
      status: "failed",
      error: "unreadable",
    });

    await db.execute(sql`delete from round_scorecard_uploads where id = ${id}`);
    const remaining = await db
      .select({ id: roundScorecardImports.id })
      .from(roundScorecardImports)
      .where(eq(roundScorecardImports.id, id));
    expect(remaining).toEqual([]);
  });

  it("still enforces the table's checks", async () => {
    const uploader = await fixtures.player();

    await expect(
      db.execute(sql`
        insert into round_scorecard_uploads (uploaded_by_player_id, image_url, status)
        values (${uploader.id}, 'https://example.com/card.jpg', 'pending')`),
    ).rejects.toMatchObject({
      cause: { constraint: "round_scorecard_imports_status_check" },
    });
  });
});
