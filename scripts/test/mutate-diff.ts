import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { literalGlob, mutatePattern } from "./mutate-pattern";

const repoRoot = execFileSync("git", ["rev-parse", "--show-toplevel"], {
  encoding: "utf8",
}).trim();

const TESTED_ROOTS = ["src/modules/", "src/lib/"];

function git(args: string[], { optional = false } = {}): string[] {
  try {
    return execFileSync("git", args, {
      cwd: repoRoot,
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
    })
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
  } catch (error) {
    if (optional) return [];
    throw error;
  }
}

function findDiffBase(): string | null {
  for (const ref of ["origin/main", "main"]) {
    const [sha] = git(["merge-base", "HEAD", ref], { optional: true });
    if (sha) return sha;
  }
  return null;
}

function isSource(file: string): boolean {
  return (
    /\.tsx?$/.test(file) &&
    !/\.test\.tsx?$/.test(file) &&
    !/(^|\/)tests\//.test(file)
  );
}

function isTested(file: string): boolean {
  return (
    TESTED_ROOTS.some((root) => file.startsWith(root)) || hasSiblingTest(file)
  );
}

function hasSiblingTest(file: string): boolean {
  const stem = file.replace(/\.tsx?$/, "");
  return [".test.ts", ".test.tsx"].some((ext) =>
    existsSync(resolve(repoRoot, stem + ext)),
  );
}

function walk(
  dir: string,
  keep: (file: string) => boolean = isSource,
): string[] {
  return readdirSync(resolve(repoRoot, dir), { withFileTypes: true }).flatMap(
    (entry) => {
      const child = join(dir, entry.name);
      if (entry.isDirectory()) return walk(child, keep);
      return keep(child) ? [child] : [];
    },
  );
}

function namedFiles(args: string[]): string[] {
  return args.flatMap((arg) => {
    const absolute = resolve(repoRoot, arg);
    if (!existsSync(absolute)) {
      console.error(`No such file or directory: ${arg}`);
      process.exit(1);
    }
    return statSync(absolute).isDirectory() ? walk(arg) : [arg];
  });
}

function moduleIntegrationTests(files: string[]): string[] {
  const modules = new Set(
    files.flatMap((file) => /^src\/modules\/([^/]+)\//.exec(file)?.[1] ?? []),
  );
  return [...modules]
    .map((name) => `src/modules/${name}/tests`)
    .filter((dir) => existsSync(resolve(repoRoot, dir)))
    .flatMap((dir) => walk(dir, isIntegrationTest))
    .sort();
}

function siblingIntegrationTests(files: string[]): string[] {
  return files
    .map((file) => file.replace(/\.tsx?$/, ".integration.test.ts"))
    .filter((file) => existsSync(resolve(repoRoot, file)));
}

function isIntegrationTest(file: string): boolean {
  return file.endsWith(".integration.test.ts");
}

type Target = { file: string; lines: string[] | null };

function changedTargets(): Target[] {
  const base = findDiffBase();
  console.log(`Diffing against ${base ? base.slice(0, 7) : "nothing"}.\n`);
  const lines = new Map<string, string[]>();
  let file: string | null = null;
  for (const line of git(["diff", "-U0", "--no-color", base ?? "HEAD"])) {
    if (line.startsWith("+++ ")) {
      file = line === "+++ /dev/null" ? null : line.slice("+++ b/".length);
      continue;
    }
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (!hunk || !file) continue;
    const start = Number(hunk[1]);
    const count = hunk[2] === undefined ? 1 : Number(hunk[2]);
    if (count === 0) continue;
    lines.set(file, [
      ...(lines.get(file) ?? []),
      `${start}-${start + count - 1}`,
    ]);
  }

  const untracked = git(["ls-files", "--others", "--exclude-standard"]);
  return [
    ...[...lines].map(([file, ranges]) => ({ file, lines: ranges })),
    ...untracked.map((file) => ({ file, lines: null })),
  ].filter(({ file }) => existsSync(resolve(repoRoot, file)));
}

const args = process.argv.slice(2);
const fromDiff = args.length === 0;
const candidates: Target[] = fromDiff
  ? changedTargets()
  : namedFiles(args).map((file) => ({ file, lines: null }));

const targets = candidates
  .filter(({ file }) => isSource(file) && isTested(file))
  .sort((a, b) => a.file.localeCompare(b.file));

if (targets.length === 0) {
  console.log(
    fromDiff
      ? `No changed source files below ${TESTED_ROOTS.join(" or ")}, ` +
          "or with a sibling test. " +
          "There is nothing worth mutating.\n" +
          "Name what to mutate yourself to grade whole files:\n\n" +
          "  pnpm test:mutation src/modules/matches/lib\n"
      : `Nothing to mutate. Mutation testing covers ${TESTED_ROOTS.join(" and ")} ` +
          "and files with a sibling test only — see TESTED_ROOTS in this file.\n",
  );
  process.exit(0);
}

console.log(`Mutation testing against ${targets.length} file(s):`);
for (const { file, lines } of targets) {
  console.log(`  - ${file}${lines ? ` (lines ${lines.join(", ")})` : ""}`);
}

const targetFiles = targets.map(({ file }) => file);
const integrationTests = [
  ...new Set([
    ...moduleIntegrationTests(targetFiles),
    ...siblingIntegrationTests(targetFiles),
  ]),
].sort();
console.log(
  integrationTests.length
    ? `With the integration tests of the changed modules and files:\n${integrationTests.map((file) => `  - ${file}`).join("\n")}`
    : "No integration tests for the changed modules or files; running unit tests only.",
);
console.log();

const mutate = targets.flatMap(({ file, lines }) =>
  lines
    ? lines.map((range) => mutatePattern(file, range))
    : [mutatePattern(file)],
);

try {
  execFileSync(
    "pnpm",
    ["exec", "stryker", "run", "--mutate", mutate.join(",")],
    {
      cwd: repoRoot,
      stdio: "inherit",
      env: {
        ...process.env,
        MUTATION_INTEGRATION_TESTS: integrationTests.map(literalGlob).join(","),
      },
    },
  );
} catch (error) {
  const status = (error as { status?: number }).status;
  process.exit(typeof status === "number" ? status : 1);
}
