import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const run = promisify(execFile);
const ROOT = process.cwd();

type Violation = {
  rule: { name: string };
  from: string;
  to: string;
  via?: { name: string }[];
};

const GUARD = 'import { requireLocalDatabase } from "./local";\n';

const PACKAGE_JSON = JSON.stringify({
  scripts: {
    "db:static": "tsx scripts/seed/static-world.ts",
    "db:dynamic":
      "tsx --import ./scripts/seed/register.mjs scripts/seed/dynamic-world.ts",
    "db:direct": "tsx scripts/seed/direct.ts && pnpm db:dynamic",
    "db:type-only": "tsx scripts/seed/type-only.ts",
    "db:guard-only": "tsx scripts/seed/guard-only.ts",
    "seed:nested": "tsx scripts/seed/images/build.ts",
    "dev:helper": "tsx scripts/dev/helper.ts",
  },
});

const FIXTURES = {
  "package.json": PACKAGE_JSON,
  "src/db/index.ts": "export const db = { query: () => [] };\n",
  "src/db/connection.ts": "export const assertLocal = () => true;\n",
  "src/db/env.ts": "export const loadDatabaseUrl = () => 'postgres://';\n",
  "src/lib/db-helper.ts":
    'import { db } from "@/db";\nexport const load = () => db.query();\n',
  "scripts/seed/local.ts":
    'import { assertLocal } from "@/db/connection";\nimport { loadDatabaseUrl } from "@/db/env";\nexport const requireLocalDatabase = () => assertLocal() && loadDatabaseUrl();\n',
  "scripts/seed/register.mjs": "export {};\n",
  "scripts/seed/world.ts":
    'import { load } from "@/lib/db-helper";\nexport const seedWorld = () => load();\n',

  "scripts/seed/static-world.ts": `${GUARD}import { seedWorld } from "./world";\nrequireLocalDatabase();\nseedWorld();\n`,
  "scripts/seed/dynamic-world.ts": `${GUARD}requireLocalDatabase();\nconst { seedWorld } = await import("./world");\nseedWorld();\n`,
  "scripts/seed/direct.ts": `${GUARD}import { db } from "@/db";\nrequireLocalDatabase();\ndb.query();\n`,
  "scripts/seed/type-only.ts": `${GUARD}import type { seedWorld } from "./world";\nrequireLocalDatabase();\nexport type Seed = typeof seedWorld;\n`,
  "scripts/seed/guard-only.ts": `${GUARD}requireLocalDatabase();\n`,
  "scripts/seed/images/build.ts":
    'import { load } from "@/lib/db-helper";\nload();\n',
  "scripts/dev/helper.ts": 'import { db } from "@/db";\ndb.query();\n',
};

let dir: string;
let violations: Violation[];

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "seed-boundaries-"));
  for (const file of [
    ".dependency-cruiser.cjs",
    ".dependency-cruiser.seed.cjs",
    "scripts/checks/directive-files.cjs",
    "scripts/checks/package-scripts.cjs",
    "tsconfig.json",
  ]) {
    await mkdir(dirname(join(dir, file)), { recursive: true });
    await cp(join(ROOT, file), join(dir, file));
  }
  await symlink(join(ROOT, "node_modules"), join(dir, "node_modules"));
  for (const [path, code] of Object.entries(FIXTURES)) {
    await mkdir(dirname(join(dir, path)), { recursive: true });
    await writeFile(join(dir, path), code);
  }
  const { stdout } = await run(
    join(ROOT, "node_modules/.bin/depcruise"),
    [
      "--config",
      ".dependency-cruiser.seed.cjs",
      "--output-type",
      "json",
      "scripts/seed",
      "scripts/dev",
    ],
    { cwd: dir },
  ).catch((error: { stdout?: string }) => {
    if (error.stdout) return { stdout: error.stdout };
    throw error;
  });
  violations = JSON.parse(stdout).summary.violations;
}, 60_000);

afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

const violationsFrom = (path: keyof typeof FIXTURES) =>
  violations.filter(
    (v) => v.rule.name === "seed-guards-before-db" && v.from === path,
  );

describe("seed-guards-before-db", () => {
  it("rejects a seed command that statically imports code reaching @/db, naming the chain", () => {
    const [violation, ...rest] = violationsFrom("scripts/seed/static-world.ts");
    expect(rest).toEqual([]);
    expect(violation.to).toBe("src/db/index.ts");
    expect(violation.via?.map((step) => step.name)).toEqual([
      "scripts/seed/world.ts",
      "src/lib/db-helper.ts",
      "src/db/index.ts",
    ]);
  });

  it("rejects a seed command that imports @/db itself", () => {
    expect(violationsFrom("scripts/seed/direct.ts").map((v) => v.to)).toEqual([
      "src/db/index.ts",
    ]);
  });

  it("rejects a seed command in a subfolder of scripts/seed/", () => {
    expect(
      violationsFrom("scripts/seed/images/build.ts").map((v) => v.to),
    ).toEqual(["src/db/index.ts"]);
  });

  it.each([
    "scripts/seed/dynamic-world.ts",
    "scripts/seed/type-only.ts",
    "scripts/seed/guard-only.ts",
  ] as const)("allows %s", (path) => {
    expect(violationsFrom(path)).toEqual([]);
  });

  it("only checks seed commands, not the libraries they load after the guard", () => {
    const froms = new Set(violations.map((v) => v.from));
    expect([...froms].sort()).toEqual([
      "scripts/seed/direct.ts",
      "scripts/seed/images/build.ts",
      "scripts/seed/static-world.ts",
    ]);
  });
});
