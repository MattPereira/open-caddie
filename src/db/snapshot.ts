import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

import { generateDrizzleJson } from "drizzle-kit/api";

type Snapshot = { id: string; prevId: string } & Record<string, unknown>;

export function newestMigrationTag(migrationsFolder: string) {
  const journal = JSON.parse(
    readFileSync(`${migrationsFolder}/meta/_journal.json`, "utf8"),
  ) as { entries: { tag: string }[] };
  return journal.entries[journal.entries.length - 1].tag;
}

export function newestSnapshotPath(migrationsFolder: string) {
  const [index] = newestMigrationTag(migrationsFolder).split("_");
  return `${migrationsFolder}/meta/${index}_snapshot.json`;
}

// Rewriting a merged migration's snapshot would hide a schema.ts change that
// has no migration, which the snapshot test exists to catch.
export function assertMigrationIsNew(tag: string, mainTags: string[]) {
  if (mainTags.includes(tag)) {
    throw new Error(
      `${tag} is already on main, so its snapshot stays as drizzle-kit wrote it. Write the change's migration first: \`pnpm db:generate --custom --name <what>\`.`,
    );
  }
}

// The snapshot the newest migration should have left: `schema.ts` as
// drizzle-kit sees it, under that migration's ids.
export function generateSnapshot(
  schema: Record<string, unknown>,
  newest: Snapshot,
): Snapshot {
  // drizzle-kit reads `schema.ts` as a module namespace, whose keys are sorted
  // by export name, and writes tables in that order. Bundlers keep source order.
  const exports = Object.fromEntries(
    Object.entries(schema).sort(([a], [b]) => (a < b ? -1 : 1)),
  );
  const {
    id: _id,
    prevId: _prevId,
    ...generated
  } = generateDrizzleJson(exports, newest.prevId);
  // drizzle-kit writes the ids first and an empty `_meta`; matching both keeps
  // the diff to real changes.
  return {
    id: newest.id,
    prevId: newest.prevId,
    ...generated,
    _meta: { columns: {}, schemas: {}, tables: {} },
  };
}

export function formatSnapshot(snapshot: Snapshot) {
  return JSON.stringify(snapshot, null, 2);
}

// Each table, enum or other named entry that differs, as `<section>: <name>`.
export function snapshotDrift(committed: object, generated: object) {
  const a = withoutIds(committed);
  const b = withoutIds(generated);
  return union(a, b).flatMap((section) => {
    const before = a[section];
    const after = b[section];
    if (!isRecord(before) || !isRecord(after)) {
      return isDeepStrictEqual(before, after) ? [] : [section];
    }
    return union(before, after)
      .filter((name) => !isDeepStrictEqual(before[name], after[name]))
      .map((name) => `${section}: ${name}`);
  });
}

// Compares what would be written: JSON drops the generated snapshot's
// undefined properties.
function withoutIds(snapshot: object): Record<string, unknown> {
  const {
    id: _id,
    prevId: _prevId,
    ...rest
  } = JSON.parse(JSON.stringify(snapshot)) as Snapshot;
  return rest;
}

function union(a: object, b: object) {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
