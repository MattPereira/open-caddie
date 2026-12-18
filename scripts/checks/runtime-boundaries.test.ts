import { beforeAll, describe, expect, it } from "vitest";
import { cruiseFixtures, type Violation } from "./cruise-fixtures";

const DB = "export const db = { query: () => [] };\n";
const SERVER_ENTRY =
  'import "server-only";\nexport const getRounds = () => [];\n';

const FIXTURES = {
  "src/db/index.ts": DB,
  "src/db/schema.ts": "export type Round = { id: string };\n",
  "src/modules/rounds/server.ts": SERVER_ENTRY,
  "src/modules/rounds/index.ts": "export const par = 72;\n",
  "src/modules/clubs/index.ts":
    'import { load } from "@/lib/db-helper";\nexport const clubs = () => load();\n',
  "src/lib/db-helper.ts":
    'import { db } from "@/db";\nexport const load = () => db.query();\n',
  "src/lib/server-entry-helper.ts":
    'import { getRounds } from "@/modules/rounds/server";\nexport const load = () => getRounds();\n',
  "src/lib/server-only-helper.ts":
    'import "server-only";\nexport const secret = () => "s";\n',
  "src/lib/pure-helper.ts": "export const double = (n: number) => n * 2;\n",
  "src/lib/type-helper.ts":
    'import type { Round } from "@/db/schema";\nimport { type getRounds } from "@/modules/rounds/server";\nexport type Rounds = ReturnType<typeof getRounds> & Round[];\n',
  "src/app/rounds/actions.ts":
    '"use server";\nimport "server-only";\nimport { db } from "@/db";\nexport async function save() { db.query(); }\n',

  "src/components/via-db-helper.tsx":
    '"use client";\nimport { load } from "@/lib/db-helper";\nexport const A = () => load();\n',
  "src/app/rounds/via-server-entry-helper.tsx":
    "// A comment may come before the directive.\n'use client'\nimport { load } from \"@/lib/server-entry-helper\";\nexport const B = () => load();\n",
  "src/components/server-only-direct.tsx":
    '"use client";\nimport "server-only";\nexport const C = () => null;\n',
  "src/components/via-server-only-helper.tsx":
    '"use client";\nimport { secret } from "@/lib/server-only-helper";\nexport const I = () => secret();\n',
  "src/components/pure.tsx":
    '"use client";\nimport { double } from "@/lib/pure-helper";\nimport { par } from "@/modules/rounds";\nexport const D = () => double(par);\n',
  "src/components/type-only.tsx":
    '"use client";\nimport type { Rounds } from "@/lib/type-helper";\nimport type { getRounds } from "@/modules/rounds/server";\nexport const E = (r: Rounds, g: typeof getRounds) => [r, g];\n',
  "src/components/server-action.tsx":
    '"use client";\nimport { save } from "@/app/rounds/actions";\nexport const F = () => save();\n',
  "src/components/server-component.tsx":
    'import { load } from "@/lib/db-helper";\nimport { getRounds } from "@/modules/rounds/server";\nexport const G = () => [load(), getRounds()];\n',
  "src/components/directive-too-late.tsx":
    'import { load } from "@/lib/db-helper";\n"use client";\nexport const H = () => load();\n',
};

let violations: Violation[];

beforeAll(async () => {
  violations = await cruiseFixtures({
    config: ".dependency-cruiser.runtime.cjs",
    configFiles: ["scripts/checks/directive-files.cjs"],
    fixtures: FIXTURES,
    targets: ["src"],
  });
}, 60_000);

const clientViolationsFrom = (path: keyof typeof FIXTURES) =>
  violations.filter(
    (v) => v.rule.name === "client-runs-in-browser" && v.from === path,
  );

describe("client-runs-in-browser", () => {
  it("rejects a client component that reaches the db through a helper, naming the chain", () => {
    const [violation, ...rest] = clientViolationsFrom(
      "src/components/via-db-helper.tsx",
    );
    expect(rest).toEqual([]);
    expect(violation.to).toBe("src/db/index.ts");
    expect(violation.via?.map((step) => step.name)).toEqual([
      "src/lib/db-helper.ts",
      "src/db/index.ts",
    ]);
  });

  it("rejects a client component that reaches a module server entry through a helper", () => {
    const tos = clientViolationsFrom(
      "src/app/rounds/via-server-entry-helper.tsx",
    ).map((v) => v.to);
    expect(tos).toContain("src/modules/rounds/server.ts");
  });

  it("rejects a client component that imports server-only", () => {
    const tos = clientViolationsFrom(
      "src/components/server-only-direct.tsx",
    ).map((v) => v.to);
    expect(tos).toEqual([expect.stringMatching(/node_modules\/server-only\//)]);
  });

  it("rejects a client component that reaches server-only through a helper", () => {
    const tos = clientViolationsFrom(
      "src/components/via-server-only-helper.tsx",
    ).map((v) => v.to);
    expect(tos).toEqual([expect.stringMatching(/node_modules\/server-only\//)]);
  });

  it.each([
    "src/components/pure.tsx",
    "src/components/type-only.tsx",
    "src/components/server-action.tsx",
    "src/components/server-component.tsx",
    "src/components/directive-too-late.tsx",
  ] as const)("allows %s", (path) => {
    expect(clientViolationsFrom(path)).toEqual([]);
  });

  it("keeps the index-runs-anywhere check", () => {
    const fromIndex = violations
      .filter((v) => v.rule.name === "index-runs-anywhere")
      .map((v) => [v.from, v.to]);
    expect(fromIndex).toEqual([
      ["src/modules/clubs/index.ts", "src/db/index.ts"],
    ]);
  });
});
