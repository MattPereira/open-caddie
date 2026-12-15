import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";

import { loadDatabaseUrl } from "@/db/env";
import {
  dropDatabases,
  listLocalDatabases,
  ownerAlive,
  staleDatabases,
} from "@/db/local-databases";

const url = loadDatabaseUrl();
const stale = staleDatabases(await listLocalDatabases(url, process.env), {
  worktrees: liveWorktrees(),
  ownerAlive,
});
await dropDatabases(url, process.env, stale);
console.log(
  stale.length
    ? `Dropped ${stale.length} stale local database(s):\n${stale.join("\n")}`
    : "No stale local databases.",
);

function liveWorktrees() {
  const porcelain = execFileSync(
    "git",
    ["worktree", "list", "--porcelain", "-z"],
    { encoding: "utf8" },
  );
  const paths = new Set<string>();
  for (const entry of porcelain.split("\0\0")) {
    const fields = entry.split("\0");
    const path = fields
      .find((field) => field.startsWith("worktree "))
      ?.slice("worktree ".length);
    if (!path || fields.some((field) => field.startsWith("prunable"))) continue;
    try {
      paths.add(realpathSync(path));
    } catch {}
  }
  return paths;
}
