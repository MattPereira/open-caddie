import { readFileSync } from "node:fs";

import { generateDrizzleJson } from "drizzle-kit/api";

type Snapshot = { id: string; prevId: string } & Record<string, unknown>;

export function newestMigrationTag(migrationsFolder: string) {
  const journal = JSON.parse(
    readFileSync(`${migrationsFolder}/meta/_journal.json`, "utf8"),
  ) as { entries: { tag: string }[] };
  const newest = journal.entries.at(-1);
  if (!newest) throw new Error(`${migrationsFolder} has no migrations`);
  return newest.tag;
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
    if (!isRecord(a[section]) || !isRecord(b[section])) {
      return sameJson(a[section], b[section]) ? [] : [section];
    }
    const before = a[section];
    const after = b[section];
    return union(before, after)
      .sort()
      .filter((name) => !sameJson(before[name], after[name]))
      .map((name) => `${section}: ${name}`);
  });
}

function withoutIds(snapshot: object): Record<string, unknown> {
  const { id: _id, prevId: _prevId, ...rest } = snapshot as Snapshot;
  return rest;
}

function union(a: object, b: object) {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sameJson(a: unknown, b: unknown) {
  return JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (!isRecord(value)) return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, sortKeys(value[key])]),
  );
}
