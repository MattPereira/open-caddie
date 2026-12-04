import {
  currentCheckout,
  loadDatabaseUrl,
  worktreeDatabaseName,
} from "@/db/env";
import { dropWorktreeDatabase } from "@/db/local-databases";

// Orca's archive hook: drops a worktree's own seed database before Orca
// deletes the worktree. Takes the worktree's path so it can run from the main
// checkout, which always has node_modules. FORCE ends any connection, such as
// the worktree's dev server.
const [path = process.cwd(), ...extra] = process.argv.slice(2);
if (extra.length) throw new Error("Usage: pnpm db:drop-worktree [<path>]");

const checkout = currentCheckout(path);
if (!checkout.linked) {
  console.log(`${checkout.path} isn't a linked worktree; nothing to drop.`);
  process.exit(0);
}
const url = new URL(loadDatabaseUrl());
url.pathname = `/${worktreeDatabaseName(checkout.path)}`;
await dropWorktreeDatabase(url.toString(), process.env);
console.log(`Dropped ${url.pathname.slice(1)} (${checkout.path}).`);
