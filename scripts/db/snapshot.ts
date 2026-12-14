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

const MIGRATIONS_FOLDER = "src/db/migrations";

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
