import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import * as schema from "./schema";
import {
  formatSnapshot,
  generateSnapshot,
  newestSnapshotPath,
  snapshotCatalog,
  snapshotDrift,
  assertMigrationIsNew,
} from "./snapshot";

const MIGRATIONS_FOLDER = "src/db/migrations";

describe("the newest snapshot", () => {
  it("matches schema.ts", () => {
    const committed = JSON.parse(
      readFileSync(newestSnapshotPath(MIGRATIONS_FOLDER), "utf8"),
    );

    const drift = snapshotDrift(committed, generateSnapshot(schema, committed));

    const report =
      drift.length === 0
        ? ""
        : [
            "schema.ts differs from the newest snapshot in src/db/migrations/meta:",
            ...drift.map((entry) => `  - ${entry}`),
            "Run `pnpm db:generate`. Only if you wrote this change's SQL yourself in a custom migration, run `pnpm db:snapshot`.",
          ].join("\n");

    expect(report).toBe("");
  });
});

describe("formatSnapshot", () => {
  it("writes a snapshot of an unchanged schema byte for byte as drizzle-kit did", () => {
    const path = newestSnapshotPath(MIGRATIONS_FOLDER);
    const committed = readFileSync(path, "utf8");

    const regenerated = formatSnapshot(
      generateSnapshot(schema, JSON.parse(committed)),
    );

    expect(regenerated).toBe(committed);
  });
});

describe("snapshotDrift", () => {
  const snapshot = {
    id: "a",
    prevId: "b",
    version: "7",
    tables: {
      "public.clubs": { name: "clubs", columns: { id: { type: "serial" } } },
      "public.rounds": { name: "rounds", columns: {} },
    },
    enums: { "public.status": { values: ["open"] } },
  };

  it("names each table and enum that is added, removed or changed", () => {
    const drift = snapshotDrift(snapshot, {
      ...snapshot,
      tables: {
        "public.clubs": { name: "clubs", columns: { id: { type: "text" } } },
        "public.seasons": { name: "seasons", columns: {} },
      },
      enums: { "public.status": { values: ["open", "closed"] } },
    });

    expect(drift).toEqual([
      "tables: public.clubs",
      "tables: public.rounds",
      "tables: public.seasons",
      "enums: public.status",
    ]);
  });

  it("names a top-level value that changed", () => {
    expect(snapshotDrift(snapshot, { ...snapshot, version: "8" })).toEqual([
      "version",
    ]);
  });

  it("names a section only one side has", () => {
    expect(
      snapshotDrift(snapshot, { ...snapshot, views: { "public.v": {} } }),
    ).toEqual(["views"]);
  });

  it("ignores ids and key order", () => {
    const reordered = {
      enums: snapshot.enums,
      version: "7",
      tables: {
        "public.rounds": snapshot.tables["public.rounds"],
        "public.clubs": snapshot.tables["public.clubs"],
      },
      prevId: "y",
      id: "x",
    };

    expect(snapshotDrift(snapshot, reordered)).toEqual([]);
  });
});

describe("assertMigrationIsNew", () => {
  it("allows a migration main doesn't have", () => {
    expect(() =>
      assertMigrationIsNew("0028_rename_a_to_b", ["0027_old"]),
    ).not.toThrow();
  });

  it("refuses a migration already on main, naming it", () => {
    expect(() =>
      assertMigrationIsNew("0027_old", ["0026_older", "0027_old"]),
    ).toThrow(/0027_old is already on main/);
  });
});

describe("snapshotCatalog", () => {
  const none = {};
  const table = {
    compositePrimaryKeys: none,
    foreignKeys: none,
    uniqueConstraints: none,
    checkConstraints: none,
    indexes: none,
  };

  it("names the primary key and sequence Postgres derives for a serial id", () => {
    const catalog = snapshotCatalog({
      tables: {
        "public.clubs": {
          ...table,
          name: "clubs",
          columns: {
            id: { name: "id", type: "serial", primaryKey: true },
            handle: { name: "handle", type: "text", primaryKey: false },
          },
          uniqueConstraints: {
            clubs_handle_unique: { name: "clubs_handle_unique" },
          },
        },
      },
    });

    expect(catalog).toEqual({
      clubs: [
        "primary key: clubs_pkey",
        "sequence: clubs_id_seq",
        "unique: clubs_handle_unique",
      ],
    });
  });

  it("lists every named constraint and index, sorted", () => {
    const catalog = snapshotCatalog({
      tables: {
        "public.greenies": {
          name: "greenies",
          columns: {
            round_id: { name: "round_id", type: "integer", primaryKey: false },
          },
          compositePrimaryKeys: { g_pk: { name: "greenies_round_id_hole_pk" } },
          foreignKeys: { g_fk: { name: "greenies_round_score_fk" } },
          uniqueConstraints: none,
          checkConstraints: { g_check: { name: "greenies_hole_check" } },
          indexes: { g_index: { name: "greenies_round_unique" } },
        },
      },
    });

    expect(catalog).toEqual({
      greenies: [
        "check: greenies_hole_check",
        "foreign key: greenies_round_score_fk",
        "index: greenies_round_unique",
        "primary key: greenies_round_id_hole_pk",
      ],
    });
  });
});
