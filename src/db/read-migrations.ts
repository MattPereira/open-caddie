import { readFileSync } from "node:fs";

import { readMigrationFiles } from "drizzle-orm/migrator";
import { Client } from "pg";

import type { AppliedMigration, RepoMigration } from "./migration-drift";

const MIGRATIONS_FOLDER = "src/db/migrations";

export async function readAppliedMigrations(connectionString: string) {
  const client = new Client({ connectionString });
  await client.connect();
  try {
    const { rows } = await client.query<{ hash: string; created_at: string }>(
      "select hash, created_at from drizzle.__drizzle_migrations",
    );
    return rows.map((row): AppliedMigration => ({
      hash: row.hash,
      createdAt: Number(row.created_at),
    }));
  } catch (error) {
    if (isUndefinedTable(error)) return [];
    throw error;
  } finally {
    await client.end();
  }
}

function isUndefinedTable(error: unknown) {
  return (error as { code?: string }).code === "42P01";
}

export function readRepoMigrations(): RepoMigration[] {
  const journal = JSON.parse(
    readFileSync(`${MIGRATIONS_FOLDER}/meta/_journal.json`, "utf8"),
  ) as { entries: { tag: string }[] };
  return readMigrationFiles({ migrationsFolder: MIGRATIONS_FOLDER }).map(
    (file, i) => ({
      tag: journal.entries[i].tag,
      when: file.folderMillis,
      hash: file.hash,
    }),
  );
}
