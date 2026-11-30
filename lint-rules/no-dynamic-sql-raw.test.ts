import { beforeAll, describe, expect, it } from "vitest";

import { lintFixtures, type Diagnostic } from "./lint-fixtures";
import { required } from "../src/lib/required";

const RULE = "local/no-dynamic-sql-raw";

const IMPORT = 'import { sql } from "drizzle-orm";\n';

const FIXTURES = {
  "src/static-literal.ts": `${IMPORT}export const a = sql.raw("now()");\n`,
  "src/static-template.ts": `${IMPORT}export const a = sql.raw(\`now()\`);\n`,
  "src/tagged.ts": `${IMPORT}export const a = (id: number) => sql\`select \${id}\`;\n`,
  "src/variable.ts": `${IMPORT}export const a = (column: string) => sql.raw(column);\n`,
  "src/interpolated.ts": `${IMPORT}export const a = (id: string) => sql.raw(\`select \${id}\`);\n`,
  "src/concatenated.ts": `${IMPORT}export const a = (id: string) => sql.raw("select " + id);\n`,
  "src/no-argument.ts": `${IMPORT}// @ts-expect-error -- fixture\nexport const a = sql.raw();\n`,
};

let results: Map<string, Diagnostic[]>;
beforeAll(async () => {
  results = await lintFixtures(FIXTURES);
}, 30_000);

const hits = (path: keyof typeof FIXTURES) =>
  required(results.get(path), path).filter((d) => d.rule === RULE);

describe("no-dynamic-sql-raw lint rule", () => {
  it.each([
    "src/variable.ts",
    "src/interpolated.ts",
    "src/concatenated.ts",
    "src/no-argument.ts",
  ] as const)("rejects %s", (path) => {
    expect(hits(path)).toHaveLength(1);
    expect(hits(path)[0].message).toMatch(/sql`` tag.*sql\.identifier/);
  });

  it.each([
    "src/static-literal.ts",
    "src/static-template.ts",
    "src/tagged.ts",
  ] as const)("allows %s", (path) => {
    expect(hits(path)).toEqual([]);
  });
});
