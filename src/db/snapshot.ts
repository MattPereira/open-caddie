import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

import { generateDrizzleJson } from "drizzle-kit/api";

type SnapshotIds = { id: string; prevId: string };
type Snapshot = SnapshotIds & Record<string, unknown>;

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

export function assertMigrationIsNew(tag: string, mainTags: string[]) {
  if (mainTags.includes(tag)) {
    throw new Error(
      `${tag} is already on main, so its snapshot stays as drizzle-kit wrote it. Write the change's migration first: \`pnpm db:generate --custom --name <what>\`.`,
    );
  }
}

export function generateSnapshot(
  schema: Record<string, unknown>,
  ids: SnapshotIds,
): Snapshot {
  const exports = Object.fromEntries(
    Object.entries(schema).sort(([a], [b]) => (a < b ? -1 : 1)),
  );
  const {
    id: _id,
    prevId: _prevId,
    ...generated
  } = generateDrizzleJson(exports, ids.prevId);
  return {
    id: ids.id,
    prevId: ids.prevId,
    ...generated,
    _meta: { columns: {}, schemas: {}, tables: {} },
  };
}

export function formatSnapshot(snapshot: Snapshot) {
  return JSON.stringify(snapshot, null, 2);
}

export function snapshotDrift(committed: object, generated: object) {
  const a = asWritten(committed);
  const b = asWritten(generated);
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

function asWritten(snapshot: object): Record<string, unknown> {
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

type SnapshotTable = {
  name: string;
  columns: Record<string, { name: string; type: string; primaryKey: boolean }>;
  compositePrimaryKeys: Record<string, { name: string }>;
  foreignKeys: Record<string, { name: string }>;
  uniqueConstraints: Record<string, { name: string }>;
  checkConstraints: Record<string, { name: string }>;
  indexes: Record<string, { name: string }>;
};

export function snapshotCatalog(snapshot: {
  tables: Record<string, SnapshotTable>;
}) {
  return Object.fromEntries(
    Object.values(snapshot.tables).map((table) => {
      const columns = Object.values(table.columns);
      const names = (kind: string, entries: Record<string, { name: string }>) =>
        Object.values(entries).map(({ name }) => `${kind}: ${name}`);
      const entries = [
        ...columns
          .filter((column) => column.primaryKey)
          .map(() => `primary key: ${table.name}_pkey`),
        ...columns
          .filter((column) => column.type === "serial")
          .map((column) => `sequence: ${table.name}_${column.name}_seq`),
        ...names("primary key", table.compositePrimaryKeys),
        ...names("foreign key", table.foreignKeys),
        ...names("unique", table.uniqueConstraints),
        ...names("check", table.checkConstraints),
        ...names("index", table.indexes),
      ];
      return [table.name, entries.sort()];
    }),
  );
}
