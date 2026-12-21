import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const PROD_DUMPS_READ_AS_TEXT_SINCE_IMPORTING_PROD_COPY_RUNS_IT = {
  "db:copy-prod": "scripts/seed/prod-copy.ts",
  "restore-bug-report-snapshots":
    ".github/actions/restore-bug-report-snapshots/action.yml",
};

const AUTH_TABLES = [
  "public.account",
  "public.session",
  'public."verificationToken"',
];

function unquote(word: string) {
  const unescaped = word.replace(/\\(["$])/g, "$1");
  const quote = unescaped[0];
  return (quote === "'" || quote === '"') && unescaped.endsWith(quote)
    ? unescaped.slice(1, -1)
    : unescaped;
}

function flagValues(text: string, flag: string) {
  const values = [...text.matchAll(new RegExp(`${flag}=(\\S+)`, "g"))].map(
    ([, value]) => unquote(value),
  );
  return [...new Set(values)].sort();
}

function dumpOf(text: string) {
  const sed = text.match(/\|\s*sed\s+('[^']*'|"(?:[^"\\]|\\.)*")/);
  return {
    schemas: flagValues(text, "--schema"),
    emptyTables: flagValues(text, "--exclude-table-data"),
    sed: sed ? unquote(sed[1]) : undefined,
  };
}

describe("dumpOf", () => {
  it("reads the same dump through bash single quotes and sh double quotes", () => {
    const single = `pg_dump --schema=public --exclude-table-data='public."t"' | sed '/x$/d' | psql`;
    const double = `pg_dump --schema=public --exclude-table-data="public.\\"t\\"" | sed "/x\\$/d" | psql`;

    expect(dumpOf(single)).toEqual({
      schemas: ["public"],
      emptyTables: ['public."t"'],
      sed: "/x$/d",
    });
    expect(dumpOf(double)).toEqual(dumpOf(single));
  });

  it("finds no sed when the dump pipes straight into psql", () => {
    expect(dumpOf("pg_dump --schema=public | psql").sed).toBeUndefined();
  });
});

describe("the prod dumps", () => {
  const [copyProd, bugReports] = Object.values(
    PROD_DUMPS_READ_AS_TEXT_SINCE_IMPORTING_PROD_COPY_RUNS_IT,
  ).map((path) => dumpOf(readFileSync(path, "utf8")));

  it("bring auth tables over empty in db:copy-prod, keeping live Google tokens and sessions off laptops", () => {
    expect(copyProd.emptyTables).toEqual([...AUTH_TABLES].sort());
  });

  it("match between db:copy-prod and restore-bug-report-snapshots, so neither copies credentials the other leaves out", () => {
    expect(bugReports).toEqual(copyProd);
  });

  it("strip the pg_attver column option Neon adds, which stock Postgres rejects", () => {
    expect(copyProd.sed).toBe("/ SET (pg_attver=[0-9]*);$/d");
    expect(copyProd.schemas).toEqual(["drizzle", "public"]);
  });
});
