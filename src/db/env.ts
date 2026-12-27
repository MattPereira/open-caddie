import { createHash } from "node:crypto";
import { realpathSync, statSync } from "node:fs";
import { join } from "node:path";
import { config } from "dotenv";

import { type ConnectionEnv, isLocalConnection } from "./connection";

const SEED_DATABASE = "open_caddie";
export const WORKTREE_DATABASE_PREFIX = "oc_dev_";
export const WORKTREE_E2E_DATABASE_PREFIX = "oc_e2e_";

export type Checkout = { path: string; linked: boolean };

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
  return `${WORKTREE_DATABASE_PREFIX}${checkoutHash(checkoutPath)}`;
}

export function worktreeE2eDatabaseName(checkoutPath: string) {
  return `${WORKTREE_E2E_DATABASE_PREFIX}${checkoutHash(checkoutPath)}`;
}

function checkoutHash(checkoutPath: string) {
  return createHash("sha256").update(checkoutPath).digest("hex").slice(0, 16);
}

export function currentCheckout(root = process.cwd()): Checkout {
  const path = realpathSync(root);
  let linked = false;
  try {
    linked = statSync(join(path, ".git")).isFile();
  } catch {}
  return { path, linked };
}
