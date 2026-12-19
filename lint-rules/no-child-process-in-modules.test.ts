import { beforeAll, describe, expect, it } from "vitest";

import { lintFixtures, type Diagnostic } from "./lint-fixtures";
import { required } from "../src/lib/required";

const RULE = "local/no-child-process-in-modules";

const USE = "export const run = () => execFileSync('ls');\n";

const FIXTURES = {
  "src/modules/a/named.ts": `import { execFileSync } from "node:child_process";\n${USE}`,
  "src/modules/a/bare.ts": `import { execFileSync } from "child_process";\n${USE}`,
  "src/modules/a/namespace.ts": `import * as cp from "node:child_process";\nexport const run = () => cp.execFileSync("ls");\n`,
  "src/modules/a/dynamic.ts": `export const run = async () => (await import("node:child_process")).execFileSync("ls");\n`,
  "src/modules/a/required.ts": `const { execFileSync } = require("child_process");\n${USE}`,
  "src/modules/a/other.ts": `import { tmpdir } from "node:os";\nexport const dir = tmpdir();\n`,
  "scripts/seed/outside.ts": `import { execFileSync } from "node:child_process";\n${USE}`,
};

let results: Map<string, Diagnostic[]>;
beforeAll(async () => {
  results = await lintFixtures(FIXTURES);
}, 30_000);

const hits = (path: keyof typeof FIXTURES) =>
  required(results.get(path), path).filter((d) => d.rule === RULE);

describe("no-child-process-in-modules lint rule", () => {
  it.each([
    "src/modules/a/named.ts",
    "src/modules/a/bare.ts",
    "src/modules/a/namespace.ts",
    "src/modules/a/dynamic.ts",
    "src/modules/a/required.ts",
  ] as const)("rejects the child process import in %s", (path) => {
    expect(hits(path)).toHaveLength(1);
    expect(hits(path)[0].message).toMatch(/scripts\//);
  });

  it.each(["src/modules/a/other.ts", "scripts/seed/outside.ts"] as const)(
    "allows %s",
    (path) => {
      expect(hits(path)).toEqual([]);
    },
  );
});
