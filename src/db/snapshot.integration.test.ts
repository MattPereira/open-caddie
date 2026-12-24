import { readFileSync } from "node:fs";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { db } from "@/db";

import { newestSnapshotPath, snapshotCatalog } from "./snapshot";

const TABLES_LEFT_FOR_THE_DROP_STEP_OF_790 = [
  "account",
  "session",
  "verificationToken",
];

describe("the migrated database", () => {
  it("has every table, constraint, index and sequence name the newest snapshot has", async () => {
    const snapshot = JSON.parse(
      readFileSync(newestSnapshotPath("src/db/migrations"), "utf8"),
    );

    expect(await readCatalog()).toEqual(snapshotCatalog(snapshot));
  });

  it("leaves out of that comparison only tables the newest snapshot no longer has", () => {
    const snapshot = JSON.parse(
      readFileSync(newestSnapshotPath("src/db/migrations"), "utf8"),
    );

    const tables = Object.keys(snapshotCatalog(snapshot));
    expect(
      TABLES_LEFT_FOR_THE_DROP_STEP_OF_790.filter((t) => tables.includes(t)),
    ).toEqual([]);
  });
});

async function readCatalog() {
  const { rows } = await db.execute<{ table: string; entry: string }>(sql`
    SELECT t.relname AS table, kind || ': ' || name AS entry
    FROM pg_class t
    JOIN pg_namespace n ON n.oid = t.relnamespace AND n.nspname = 'public'
    CROSS JOIN LATERAL (
      SELECT CASE contype WHEN 'p' THEN 'primary key' WHEN 'f' THEN 'foreign key'
        WHEN 'u' THEN 'unique' WHEN 'c' THEN 'check' END, conname
      FROM pg_constraint WHERE conrelid = t.oid AND contype IN ('p', 'f', 'u', 'c')
      UNION ALL
      SELECT 'index', i.relname FROM pg_index x JOIN pg_class i ON i.oid = x.indexrelid
      WHERE x.indrelid = t.oid
        AND NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conindid = i.oid AND contype IN ('p', 'u')
        )
      UNION ALL
      SELECT 'sequence', s.relname FROM pg_depend d JOIN pg_class s ON s.oid = d.objid
      WHERE d.refobjid = t.oid AND s.relkind = 'S'
    ) AS names(kind, name)
    WHERE t.relkind = 'r'
      AND t.relname NOT IN ${TABLES_LEFT_FOR_THE_DROP_STEP_OF_790}
  `);
  const catalog: Record<string, string[]> = {};
  for (const { table, entry } of rows) (catalog[table] ??= []).push(entry);
  for (const entries of Object.values(catalog)) entries.sort();
  return catalog;
}
