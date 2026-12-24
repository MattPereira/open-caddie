import { readFile } from "node:fs/promises";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { type Transaction } from "@/db";
import { rolledBack } from "@/test/db/rollback";

const dropIsPlatformAdmin = readFile(
  new URL("./migrations/0040_drop_is_platform_admin.sql", import.meta.url),
  "utf8",
);

async function runDrop(tx: Transaction) {
  await tx.execute(await dropIsPlatformAdmin);
}

async function recreateIsPlatformAdminColumn(tx: Transaction) {
  await tx.execute(
    sql`ALTER TABLE "user" ADD COLUMN "isPlatformAdmin" boolean DEFAULT false NOT NULL`,
  );
}

async function hasIsPlatformAdminColumn(tx: Transaction) {
  const { rows } = await tx.execute(sql`
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'user'
      AND column_name = 'isPlatformAdmin'
  `);
  return rows.length > 0;
}

describe("dropping the isPlatformAdmin column", () => {
  it("leaves no isPlatformAdmin column in the migrated database", async () => {
    expect(await rolledBack(hasIsPlatformAdminColumn)).toBe(false);
  });

  it("drops the column where it still exists", async () => {
    const [before, after] = await rolledBack(async (tx) => {
      await recreateIsPlatformAdminColumn(tx);
      const found = await hasIsPlatformAdminColumn(tx);
      await runDrop(tx);
      return [found, await hasIsPlatformAdminColumn(tx)];
    });

    expect([before, after]).toEqual([true, false]);
  });

  it("keeps every Player and their role", async () => {
    const id = crypto.randomUUID();
    const kept = await rolledBack(async (tx) => {
      await recreateIsPlatformAdminColumn(tx);
      await tx.execute(sql`
        INSERT INTO "user" ("id", "email", "isPlatformAdmin", "role")
        VALUES (${id}, 'admin@example.com', true, 'admin')
      `);
      await runDrop(tx);
      const { rows } = await tx.execute<{ email: string; role: string }>(
        sql`SELECT "email", "role" FROM "user" WHERE "id" = ${id}`,
      );
      return rows;
    });

    expect(kept).toEqual([{ email: "admin@example.com", role: "admin" }]);
  });

  it("runs again without failing once the column is gone", async () => {
    const remaining = await rolledBack(async (tx) => {
      await runDrop(tx);
      await runDrop(tx);
      return hasIsPlatformAdminColumn(tx);
    });

    expect(remaining).toBe(false);
  });
});
