import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const { scripts } = JSON.parse(readFileSync("package.json", "utf8")) as {
  scripts: Record<string, string>;
};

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

it("check runs the module tests and export collision checks", () => {
  expect(scripts.check).toContain("pnpm run check:module-tests");
  expect(scripts.check).toContain("pnpm run check:export-collisions");
});

describe("check's verdict", () => {
  const VERDICT = "pnpm check exited 0: every step passed";
  const steps = [...scripts.check.matchAll(/pnpm run ([\w:-]+)/g)].map(
    ([, step]) => step,
  );
  let bin: string;

  beforeAll(() => {
    bin = mkdtempSync(join(tmpdir(), "fake-pnpm-"));
    writeFileSync(
      join(bin, "pnpm"),
      '#!/bin/sh\necho "ran $2"\n[ "$2" != "$FAILING_STEP" ]\n',
      { mode: 0o755 },
    );
  });

  afterAll(() => rmSync(bin, { recursive: true }));

  function runCheck(failingStep = "") {
    const { status, stdout } = spawnSync("sh", ["-c", scripts.check], {
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: [bin, dirname(process.execPath), process.env.PATH].join(
          delimiter,
        ),
        FAILING_STEP: failingStep,
      },
    });
    return { status, lines: stdout.trimEnd().split("\n") };
  }

  it("is the last line when every step passes", () => {
    const { status, lines } = runCheck();
    expect(status).toBe(0);
    expect(lines).toEqual([...steps.map((step) => `ran ${step}`), VERDICT]);
  });

  it.each(steps)("is missing when %s fails", (step) => {
    const { status, lines } = runCheck(step);
    expect(status).not.toBe(0);
    expect(lines.at(-1)).toBe(`ran ${step}`);
  });

  it("is not in the command pnpm prints before running it", () => {
    expect(scripts.check).not.toContain(VERDICT);
  });
});
