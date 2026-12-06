import { sql } from "drizzle-orm";
import { beforeAll, beforeEach } from "vitest";

import {
  databaseUrl,
  quoteIdent,
  runDatabaseName,
  stampRunDatabase,
  templateName,
  withMaintenanceClient,
  workerName,
} from "./databases";

// Runs in each worker before the suite's imports, so `@/db` binds to this
// worker's database. A pool ID belongs to one worker at a time, so the
// existence check cannot race another worker.
const base = runDatabaseName(process.env);
const database = workerName(base, process.env.VITEST_POOL_ID ?? "0");

await withMaintenanceClient(process.env, async (client) => {
  const { rowCount } = await client.query(
    "SELECT 1 FROM pg_database WHERE datname = $1",
    [database],
  );
  if (!rowCount) {
    await client.query(
      `CREATE DATABASE ${quoteIdent(database)} TEMPLATE ${quoteIdent(templateName(base))}`,
    );
    await stampRunDatabase(process.env, client, database);
  }
});

process.env.DATABASE_URL = databaseUrl(process.env, database);
process.env.DATABASE_NAME = database;

const { db } = await import("@/db");

// Not TRUNCATE: it gives every table, index and sequence a new file, and the
// next checkpoint fsyncs each one. Hundreds of tests' worth made the DROP
// DATABASE at teardown wait 30s+; DELETE and setval reuse the files. Tables
// come from the catalog so new ones need no upkeep; drizzle's migrations live
// in their own schema and survive. The replica role skips foreign-key
// triggers, so table order doesn't matter; setting it needs a superuser,
// which local and CI Postgres both connect as.
const reset = sql`DO $$
DECLARE t text;
BEGIN
  PERFORM set_config('session_replication_role', 'replica', true);
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('DELETE FROM public.%I', t);
  END LOOP;
  PERFORM setval(s.seqrelid, s.seqstart, false)
    FROM pg_sequence s JOIN pg_class c ON c.oid = s.seqrelid
    WHERE c.relnamespace = 'public'::regnamespace;
END $$`;

async function resetDatabase() {
  await db.execute(reset);
}

// Runs before the file's own beforeAll, so rows a file sets up there start
// from empty.
beforeAll(resetDatabase);

// Tests tagged `keeps-rows` share what the file's beforeAll set up, so they
// must not write.
beforeEach(async ({ task }) => {
  if (!task.tags?.includes("keeps-rows")) await resetDatabase();
});
