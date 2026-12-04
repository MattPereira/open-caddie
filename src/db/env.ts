import { createHash } from "node:crypto";
import { realpathSync, statSync } from "node:fs";
import { join } from "node:path";
import { config } from "dotenv";

import { type ConnectionEnv, isLocalConnection } from "./connection";

// The local seed every checkout's env file names. Linked worktrees swap it for
// a database of their own, so one branch's migrations or `db:reset` can't break
// another's; the prod copy (`open_caddie_prod`) stays shared on purpose.
export const SEED_DATABASE = "open_caddie";
export const WORKTREE_DATABASE_PREFIX = "oc_dev_";

export type Checkout = { path: string; linked: boolean };

// For database CLIs (drizzle-kit, the seed, the migration check), not the app.
// Variables already set win over both files: the Vercel build sets
// DATABASE_URL itself. .env.development.local holds the local database;
// .env.local is `vercel env pull`'s and may still carry a Neon URL.
export function loadDatabaseUrl() {
  config({ path: [".env.development.local", ".env.local"], quiet: true });
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set (.env.development.local)");
  }
  process.env.DATABASE_URL = worktreeDatabaseUrl(
    url,
    currentCheckout(),
    process.env,
  );
  return process.env.DATABASE_URL;
}

export function worktreeDatabaseUrl(
  url: string,
  checkout: Checkout,
  env: ConnectionEnv = {},
) {
  if (!checkout.linked) return url;
  if (!isLocalConnection({ connectionString: url }, env)) return url;
  const parsed = new URL(url);
  if (parsed.pathname !== `/${SEED_DATABASE}`) return url;
  if (env.DATABASE_LOCAL_SOCKET) {
    throw new Error(
      "A linked worktree needs DATABASE_URL as a URL, not DATABASE_LOCAL_SOCKET, which connects by DATABASE_NAME and would share the main checkout's seed",
    );
  }
  parsed.pathname = `/${worktreeDatabaseName(checkout.path)}`;
  return parsed.toString();
}

export function worktreeDatabaseName(checkoutPath: string) {
  const hash = createHash("sha256").update(checkoutPath).digest("hex");
  return `${WORKTREE_DATABASE_PREFIX}${hash.slice(0, 16)}`;
}

// A linked worktree's `.git` is a file pointing at the main repo's git dir.
export function currentCheckout(root = process.cwd()): Checkout {
  const path = realpathSync(root);
  let linked = false;
  try {
    linked = statSync(join(path, ".git")).isFile();
  } catch {
    // No .git (a Vercel build or an exported tree): not a worktree.
  }
  return { path, linked };
}
