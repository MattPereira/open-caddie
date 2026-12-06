import {
  databaseUrl,
  quoteIdent,
  runDatabaseName,
  stampRunDatabase,
  templateName,
  withMaintenanceClient,
  workerName,
} from "./databases";

// A module, not inline in setup.ts: the integration project shares modules
// across a worker's files (isolate: false), so this runs once per worker while
// setup.ts runs before every file. A pool ID belongs to one worker at a time,
// so the existence check cannot race another worker.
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
