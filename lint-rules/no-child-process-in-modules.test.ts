import { beforeAll, describe, expect, it } from "vitest";

import { lintFixtures, type Diagnostic } from "./lint-fixtures";
import { required } from "../src/lib/required";

const RULE = "local/no-child-process-in-modules";

const USE = "export const run = () => execFileSync('ls');\n";

const FIXTURES = {
  "src/modules/a/named.ts": `import { execFileSync } from "node:child_process";\n${USE}`,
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
  it("rejects a node:child_process import in a module", () => {
    expect(hits("src/modules/a/named.ts")).toHaveLength(1);
  });

  it.each(["src/modules/a/other.ts", "scripts/seed/outside.ts"] as const)(
    "allows %s",
    (path) => {
      expect(hits(path)).toEqual([]);
    },
  );
});
