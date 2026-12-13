import {
  databaseUrl,
  quoteIdent,
  runDatabaseName,
  stampRunDatabase,
  templateName,
  withMaintenanceClient,
  workerName,
} from "./databases";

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
