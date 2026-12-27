import {
  currentCheckout,
  loadDatabaseUrl,
  worktreeDatabaseName,
  worktreeE2eDatabaseName,
} from "@/db/env";
import { dropWorktreeDatabase } from "@/db/local-databases";

const [path = process.cwd(), ...extra] = process.argv.slice(2);
if (extra.length) throw new Error("Usage: pnpm db:drop-worktree [<path>]");

const checkout = currentCheckout(path);
if (!checkout.linked) {
  console.log(`${checkout.path} isn't a linked worktree; nothing to drop.`);
  process.exit(0);
}
const url = new URL(loadDatabaseUrl());
for (const name of [
  worktreeDatabaseName(checkout.path),
  worktreeE2eDatabaseName(checkout.path),
]) {
  url.pathname = `/${name}`;
  await dropWorktreeDatabase(url.toString(), process.env);
  console.log(`Dropped ${name} (${checkout.path}).`);
}
