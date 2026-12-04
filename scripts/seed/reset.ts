import { Client } from "pg";

import {
  ensureWorktreeSeed,
  migrateLocalDatabase,
  requireLocalDatabase,
} from "./local";

// Migrates here rather than through `pnpm db:migrate`: drizzle-kit connects
// with DATABASE_URL alone, which can differ from the socket connection the
// guard checked.
await ensureWorktreeSeed();
const client = new Client(requireLocalDatabase());
await client.connect();
try {
  // drizzle keeps its migration journal in the `drizzle` schema; leaving it
  // would make migrate skip every migration.
  await client.query(`
    drop schema if exists drizzle cascade;
    drop schema if exists public cascade;
    create schema public;
  `);
} finally {
  await client.end();
}
await migrateLocalDatabase();
console.log("Emptied and migrated the database.");
