import { beforeAll, describe, expect, it } from "vitest";

import { lintFixtures, type Diagnostic } from "./lint-fixtures";
import { required } from "../src/lib/required";

const RULE = "local/no-raw-test-client";

const IMPORTS = 'import pg, { Client } from "pg";\n';

const FIXTURES = {
  "src/test/db/global-setup.ts": `${IMPORTS}new Client({ connectionString: "postgres:///x" });\n`,
  "src/test/db/namespaced.ts": `${IMPORTS}new pg.Client("postgres:///x");\n`,
  "src/test/fixtures/raw.ts": `${IMPORTS}new Client();\n`,
  "src/test/db/pool.ts": `import { Pool } from "pg";\nnew Pool({});\n`,
  "src/test/db/aliased.ts": `import { Client as PgClient } from "pg";\nnew PgClient({});\n`,
  "src/test/db/databases.ts": `${IMPORTS}new Client({});\n`,
  "src/test/db/guarded.ts": `${IMPORTS}import { connectTestClient } from "./databases";\nawait connectTestClient(process.env, "x");\n`,
  "src/db/local-databases.ts": `${IMPORTS}new Client({});\n`,
};

let results: Map<string, Diagnostic[]>;
beforeAll(async () => {
  results = await lintFixtures(FIXTURES);
}, 30_000);

const hits = (path: keyof typeof FIXTURES) =>
  required(results.get(path), path).filter((d) => d.rule === RULE);

describe("no-raw-test-client lint rule", () => {
  it.each([
    "src/test/db/global-setup.ts",
    "src/test/db/namespaced.ts",
    "src/test/fixtures/raw.ts",
    "src/test/db/pool.ts",
    "src/test/db/aliased.ts",
  ] as const)("rejects a raw connection in %s", (path) => {
    expect(hits(path)).toHaveLength(1);
    expect(hits(path)[0].message).toMatch(/connectTestClient/);
  });

  it.each([
    "src/test/db/databases.ts",
    "src/test/db/guarded.ts",
    "src/db/local-databases.ts",
  ] as const)("allows %s", (path) => {
    expect(hits(path)).toEqual([]);
  });
});
