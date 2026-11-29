import { test as setup } from "@playwright/test";
import pg from "pg";

import { e2eDatabaseEnv, pnpmOnE2eDatabase } from "./database";
import { seedRoutesFile } from "./seed-routes";

// So a first local run needs no `createdb`. CI's Postgres service creates it.
async function createE2eDatabaseIfMissing() {
  if (process.env.CI) return;
  const url = new URL(e2eDatabaseEnv.DATABASE_URL);
  const name = decodeURIComponent(url.pathname.slice(1));
  url.pathname = "/postgres";
  const client = new pg.Client({ connectionString: url.toString() });
  await client.connect();
  try {
    const { rowCount } = await client.query(
      "select 1 from pg_database where datname = $1",
      [name],
    );
    if (!rowCount) {
      await client.query(`create database ${client.escapeIdentifier(name)}`);
    }
  } finally {
    await client.end();
  }
}

setup("reset and seed the e2e database", async () => {
  await createE2eDatabaseIfMissing();
  pnpmOnE2eDatabase(["db:reset"], { SEED_ROUTES_FILE: seedRoutesFile });
});
