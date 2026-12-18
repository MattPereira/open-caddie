import { beforeAll, describe, expect, it } from "vitest";

import { lintFixtures, type Diagnostic } from "./lint-fixtures";
import { required } from "../src/lib/required";

const RULE = "local/no-integration-module-mock";

const IMPORTS = 'import { vi } from "vitest";\n';

const FIXTURES = {
  "src/modules/a/tests/mock.integration.test.ts": `${IMPORTS}vi.mock("@vercel/blob", () => ({}));\n`,
  "src/modules/a/tests/partial.integration.test.ts": `${IMPORTS}vi.mock("@/auth", async (importOriginal) => importOriginal());\n`,
  "src/modules/a/tests/do-mock.integration.test.ts": `${IMPORTS}vi.doMock("@/auth");\n`,
  "src/lib/unmock.integration.test.ts": `${IMPORTS}vi.unmock("@/auth");\n`,
  "src/modules/a/tests/aliased.integration.test.ts": `import { vi as v } from "vitest";\nv.mock("@/auth");\n`,
  "src/modules/a/tests/namespace.integration.test.ts": `import * as vitest from "vitest";\nvitest.vi.mock("@/auth");\n`,
  "src/modules/a/tests/spy.integration.test.ts": `${IMPORTS}vi.spyOn(console, "error");\nvi.stubEnv("A", "b");\n`,
  "src/modules/a/tests/unit.test.ts": `${IMPORTS}vi.mock("@/auth");\n`,
  "src/test/mocks/setup.ts": `${IMPORTS}vi.mock("@/auth");\n`,
};

let results: Map<string, Diagnostic[]>;
beforeAll(async () => {
  results = await lintFixtures(FIXTURES);
}, 30_000);

const hits = (path: keyof typeof FIXTURES) =>
  required(results.get(path), path).filter((d) => d.rule === RULE);

describe("no-integration-module-mock lint rule", () => {
  it.each([
    "src/modules/a/tests/mock.integration.test.ts",
    "src/modules/a/tests/partial.integration.test.ts",
    "src/modules/a/tests/do-mock.integration.test.ts",
    "src/lib/unmock.integration.test.ts",
    "src/modules/a/tests/aliased.integration.test.ts",
    "src/modules/a/tests/namespace.integration.test.ts",
  ] as const)("rejects a module mock in %s", (path) => {
    expect(hits(path)).toHaveLength(1);
    expect(hits(path)[0].message).toMatch(/src\/test\/mocks\/setup\.ts/);
  });

  it.each([
    "src/modules/a/tests/spy.integration.test.ts",
    "src/modules/a/tests/unit.test.ts",
    "src/test/mocks/setup.ts",
  ] as const)("allows %s", (path) => {
    expect(hits(path)).toEqual([]);
  });
});
