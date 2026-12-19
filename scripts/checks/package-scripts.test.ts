import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { packageScriptFiles } from "./package-scripts.cjs";

const { scripts } = JSON.parse(readFileSync("package.json", "utf8")) as {
  scripts: Record<string, string>;
};

const referencedFiles = packageScriptFiles();

describe("package.json scripts", () => {
  it("reference at least the seed and dev-agent scripts", () => {
    const files = referencedFiles.map(({ file }) => file);
    expect(files).toContain("scripts/seed/index.ts");
    expect(files).toContain("scripts/seed/register.mjs");
    expect(files).toContain("scripts/dev/dev-agent.ts");
  });

  it.each(referencedFiles)("$name runs $file, which exists", ({ file }) => {
    expect(existsSync(file)).toBe(true);
  });
});

it("lint:boundaries prints depcruise rule comments", () => {
  const calls = scripts["lint:boundaries"]
    .split("&&")
    .filter((c) => c.includes("depcruise"));
  expect(calls.length).toBeGreaterThan(0);
  for (const call of calls) expect(call).toContain("--output-type err-long");
});

it("check runs the dead code check", () => {
  expect(scripts.check).toContain("pnpm run lint:deadcode");
  expect(scripts["lint:deadcode"]).toMatch(/^knip\b/);
});

it("check runs the file-size check", () => {
  expect(scripts.check).toContain("pnpm run check:file-tokens");
});

it("check runs the doc link check", () => {
  expect(scripts.check).toContain("pnpm run check:doc-links");
});

it("check runs the module tests and export collision checks", () => {
  expect(scripts.check).toContain("pnpm run check:module-tests");
  expect(scripts.check).toContain("pnpm run check:export-collisions");
});
