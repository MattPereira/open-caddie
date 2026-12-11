import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const { scripts } = JSON.parse(readFileSync("package.json", "utf8")) as {
  scripts: Record<string, string>;
};

// tsx and node take any path without complaint until the command runs, so a
// moved script would otherwise break only when someone next runs it.
const SCRIPT_FILE =
  /(?:^|\s)(?:\.\/)?((?:src|scripts|evals)\/[\w./-]+\.(?:ts|mjs))/g;

const referencedFiles = Object.entries(scripts).flatMap(([name, command]) =>
  [...command.matchAll(SCRIPT_FILE)].map((match) => ({
    name,
    file: match[1],
  })),
);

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

// The default depcruise output drops each rule's comment, which is where the
// config says how to fix a violation.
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

// CI's Lint step runs `pnpm lint`, so the file-size check rides along with it.
it("lint runs the file-size check over every tracked file", () => {
  expect(scripts.lint).toContain("pnpm run check:file-tokens");
  expect(scripts["check:file-tokens"]).toMatch(/^git ls-files -z /);
  for (const extension of ["js", "mjs", "cjs", "ts", "tsx"])
    expect(scripts["check:file-tokens"]).toContain(`'*.${extension}'`);
});
