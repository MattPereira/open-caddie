import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

import * as schema from "@/db/schema";
import {
  assertMigrationIsNew,
  formatSnapshot,
  generateSnapshot,
  newestMigrationTag,
  newestSnapshotPath,
} from "@/db/snapshot";

// After `pnpm db:generate --custom`, whose snapshot is a copy of the previous
// one: rewrites it from schema.ts so the next `db:generate` doesn't see the
// change again (EXPAND-CONTRACT-TABLES.md).
const MIGRATIONS_FOLDER = "src/db/migrations";

// A stale origin/main would let this rewrite a migration that has since merged.
execFileSync("git", ["fetch", "--quiet", "origin", "main"]);
const mainJournal = JSON.parse(
  execFileSync(
    "git",
    ["show", `origin/main:${MIGRATIONS_FOLDER}/meta/_journal.json`],
    { encoding: "utf8" },
  ),
) as { entries: { tag: string }[] };
assertMigrationIsNew(
  newestMigrationTag(MIGRATIONS_FOLDER),
  mainJournal.entries.map((entry) => entry.tag),
);

const path = newestSnapshotPath(MIGRATIONS_FOLDER);
const newest = JSON.parse(readFileSync(path, "utf8"));
writeFileSync(path, formatSnapshot(generateSnapshot(schema, newest)));
console.log(`Rewrote ${path} from schema.ts.`);
