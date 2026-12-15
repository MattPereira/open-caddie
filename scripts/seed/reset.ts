import { Client } from "pg";

import {
  ensureWorktreeSeed,
  migrateLocalDatabase,
  requireLocalDatabase,
} from "./local";

await ensureWorktreeSeed();
const client = new Client(requireLocalDatabase());
await client.connect();
try {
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
