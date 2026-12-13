/**
 * Diff-based mutation testing, ported from cohort-005's `scripts/mutate-diff.ts`.
 *
 * Limits Stryker to the lines this branch touches: a whole-file run is too
 * slow for the verification loop, and a mutant on a line you did not write
 * grades code that is not yours. A line is touched if it was added or changed
 * since the merge base with `origin/main` (committed, staged or unstaged), or
 * sits in an untracked file.
 *
 * Name files or directories to skip the diff and grade every line of them:
 *
 *     pnpm test:mutation src/modules/matches/lib/scoring.ts
 *     pnpm test:mutation src/modules/matches/lib
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

// Git reports paths from the top of the repo; `existsSync` resolves from the
// cwd. Without this, a run from a subdirectory finds nothing and falsely passes.
const repoRoot = execFileSync("git", ["rev-parse", "--show-toplevel"], {
  encoding: "utf8",
}).trim();

// Code that unit and integration tests reach. Most of `src/app` and
// `src/components` is UI covered only by e2e, where every mutant survives or, with no importing
// test, Stryker stops with "No tests were executed". A file elsewhere that has
// its own `<name>.test.ts(x)` beside it is pure logic and counts too.
const TESTED_ROOTS = ["src/modules/", "src/lib/"];

/**
 * A failure throws: a diff git could not produce must stop the run, not read
 * as "nothing changed". `optional` is only for failures that are an answer,
 * such as a missing ref. The buffer is raised because a branch diff can pass
 * `execFileSync`'s 1 MB default.
 */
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

/** Null in a clone with neither ref: only uncommitted changes are examined. */
function findDiffBase(): string | null {
  for (const ref of ["origin/main", "main"]) {
    const [sha] = git(["merge-base", "HEAD", ref], { optional: true });
    if (sha) return sha;
  }
  return null;
}

/**
 * A module's `tests/` folder holds fixtures as well as `*.test.ts` files. They
 * are test code, so their mutants grade nothing and only pad the survivors.
 */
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

/**
 * The `*.integration.test.ts` files of each module a target sits in. Stryker's
 * `related` search cannot narrow integration tests itself: they all import
 * the shared fixtures, which import nearly every module, so it picks 27 of 29 files and
 * the initial run takes ~50s instead of ~4s. Tests in other modules that also
 * reach the code are skipped, so a survivor here can still be killed by the
 * full `pnpm test`.
 */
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

/**
 * Code outside the modules, such as `src/lib/auth/sign-in-link.ts`, keeps its
 * integration test beside it rather than in a module's `tests/`.
 */
function siblingIntegrationTests(files: string[]): string[] {
  return files
    .map((file) => file.replace(/\.tsx?$/, ".integration.test.ts"))
    .filter((file) => existsSync(resolve(repoRoot, file)));
}

function isIntegrationTest(file: string): boolean {
  return file.endsWith(".integration.test.ts");
}

/** Line ranges like "70-73"; null means every line of the file. */
type Target = { file: string; lines: string[] | null };

/**
 * `git diff -U0 <base>` compares the base with the work tree, so one diff
 * holds committed, staged and unstaged changes. A hunk header
 * `@@ -a,b +start,count @@` gives the new lines; a count of 0 only deletes,
 * leaving nothing to mutate.
 */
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
  ].filter(({ file }) => existsSync(resolve(repoRoot, file))); // drop deletions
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

// Stryker reads `file:70-73` as lines 70 to 73 of that file.
const mutate = targets.flatMap(({ file, lines }) =>
  lines ? lines.map((range) => `${file}:${range}`) : [file],
);

// One argument, no shell: a path with a space or shell character must not
// change the command.
try {
  execFileSync(
    "pnpm",
    ["exec", "stryker", "run", "--mutate", mutate.join(",")],
    {
      cwd: repoRoot,
      stdio: "inherit",
      // Read by vitest.mutation.config.ts in every Stryker test runner.
      env: {
        ...process.env,
        MUTATION_INTEGRATION_TESTS: integrationTests.join(","),
      },
    },
  );
} catch (error) {
  const status = (error as { status?: number }).status;
  process.exit(typeof status === "number" ? status : 1);
}
