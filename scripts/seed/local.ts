import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";

import { assertLocalConnection, nodePostgresConfig } from "@/db/connection";
import {
  currentCheckout,
  loadDatabaseUrl,
  worktreeDatabaseName,
} from "@/db/env";
import { ensureWorktreeDatabase } from "@/db/local-databases";

import { prodCopyUrl } from "./prod-copy-url";

export function requireLocalDatabase(url = loadDatabaseUrl()) {
  process.env.DATABASE_DRIVER ??= "node-postgres";
  if (process.env.DATABASE_DRIVER !== "node-postgres") {
    throw new Error(
      "Local database commands need DATABASE_DRIVER=node-postgres",
    );
  }
  const connection = nodePostgresConfig(
    process.env,
    url,
    process.env.DATABASE_NAME,
  );
  assertLocalConnection(connection, process.env);
  return connection;
}

export function requireProdCopyUrl() {
  requireLocalDatabase();
  if (process.env.DATABASE_LOCAL_SOCKET) {
    throw new Error(
      "Set DATABASE_URL as a URL (postgresql:///open_caddie?host=/var/run/postgresql), not DATABASE_LOCAL_SOCKET",
    );
  }
  const copyUrl = prodCopyUrl(process.env.DATABASE_URL ?? "");
  assertLocalConnection({ connectionString: copyUrl }, process.env);
  return copyUrl;
}

export async function ensureWorktreeSeed() {
  requireLocalDatabase();
  const url = process.env.DATABASE_URL ?? "";
  const checkout = currentCheckout();
  const isWorktreeSeed =
    checkout.linked &&
    new URL(url).pathname === `/${worktreeDatabaseName(checkout.path)}`;
  if (!isWorktreeSeed) return { worktree: false, created: false };
  const { created } = await ensureWorktreeDatabase(
    url,
    checkout.path,
    process.env,
  );
  return { worktree: true, created };
}

export async function migrateLocalDatabase() {
  const client = new Client(requireLocalDatabase());
  await client.connect();
  try {
    await migrate(drizzle({ client }), {
      migrationsFolder: "src/db/migrations",
    });
  } finally {
    await client.end();
  }
}
