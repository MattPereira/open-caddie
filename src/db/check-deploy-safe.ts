import {
  type ChildProcess,
  execFileSync,
  spawn,
  spawnSync,
} from "node:child_process";
import { cpSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// Production runs origin/main's code on this branch's schema from the moment
// Vercel migrates until the new build is live, and for good if the build
// fails. This runs main's own integration tests on this branch's migrations to prove
// that pairing works. TEST_DATABASE_URL only: the integration project refuses non-local
// URLs (ADR 0008), so this never reaches Neon.

const BASE = "origin/main";
const MIGRATIONS = "src/db/migrations";

const git = (...args: string[]) =>
  execFileSync("git", args, { encoding: "utf8" }).split("\n").filter(Boolean);

// Working tree, not HEAD, so a local run sees a migration not yet committed.
const [mergeBase] = git("merge-base", BASE, "HEAD");
const changed = [
  ...git("diff", "--name-only", mergeBase, "--", MIGRATIONS),
  ...git("ls-files", "--others", "--exclude-standard", "--", MIGRATIONS),
];

if (changed.length === 0) {
  console.log(`No migration changes since ${BASE}.`);
  process.exit(0);
}

// A branch behind main would delete main's newer migrations in the worktree,
// and main's tests would then fail for the wrong reason.
const behind = git(
  "diff",
  "--name-only",
  "--diff-filter=DM",
  BASE,
  "--",
  `${MIGRATIONS}/*.sql`,
);
if (behind.length > 0) {
  console.error(
    [
      `These migrations on ${BASE} are missing or edited here; rebase on ${BASE} first:`,
      ...behind,
    ].join("\n"),
  );
  process.exit(1);
}

const root = git("rev-parse", "--show-toplevel")[0];
const worktree = mkdtempSync(path.join(tmpdir(), "open-caddie-deploy-safe-"));

// Stays alive until the tests exit, so the finally below always cleans up.
// The tests run in their own process group, so this is the only way a signal
// reaches them, and it reaches vitest itself, not just the pnpm wrapper.
let tests: ChildProcess | undefined;
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    if (tests?.pid) process.kill(-tests.pid, signal);
  });
}

// One database per worker (ADR 0008): left uncapped, a local run clones one
// per core and floods the Postgres other worktrees share (#377).
const LOCAL_MAX_WORKERS = 4;

let installed = false;
let status = 1;
const testRuns = new Set<string>();
try {
  git("worktree", "add", "--detach", worktree, BASE);

  const liveMigrations = path.join(worktree, MIGRATIONS);
  rmSync(liveMigrations, { recursive: true, force: true });
  cpSync(path.join(root, MIGRATIONS), liveMigrations, { recursive: true });

  // Gitignored, and where local runs get TEST_DATABASE_URL from.
  const envTest = path.join(root, ".env.test");
  if (existsSync(envTest)) cpSync(envTest, path.join(worktree, ".env.test"));

  installed =
    run("pnpm", ["install", "--frozen-lockfile", "--prefer-offline"]) === 0;
  if (installed) status = await runTestsCollectingRunIds();
} finally {
  // A run normally drops its own databases, but main's lifecycle tests spawn
  // nested runs that leak theirs when those tests fail.
  for (const id of testRuns) run("pnpm", ["--silent", "test:db:cleanup", id]);
  spawnSync("git", ["worktree", "remove", "--force", worktree]);
  rmSync(worktree, { recursive: true, force: true });
  spawnSync("git", ["worktree", "prune"]);
}

if (!installed) {
  console.error(`Installing ${BASE}'s dependencies failed; see above.`);
} else if (status !== 0) {
  console.error(
    [
      `${BASE}'s integration tests fail on this branch's migrations: production would break between migrate and deploy.`,
      "Split the migration: .agents/skills/database-migrations/SKILL.md, Breaking statements.",
    ].join("\n"),
  );
}
process.exit(status);

async function runTestsCollectingRunIds() {
  const args = process.env.CI ? [] : [`--maxWorkers=${LOCAL_MAX_WORKERS}`];
  console.log(`[check-deploy-safe] pnpm test:integration ${args.join(" ")}`);
  const child = (tests = spawn("pnpm", ["test:integration", ...args], {
    cwd: worktree,
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  }));
  const collect = (out: NodeJS.WriteStream) => {
    let partial = "";
    return (chunk: Buffer) => {
      out.write(chunk);
      const lines = (partial + chunk.toString()).split("\n");
      partial = lines.pop() ?? "";
      // The line src/test/db/global-setup.ts logs for each run.
      for (const line of lines) {
        const id = /\[db\] Test run ([a-f0-9]{32})/.exec(line)?.[1];
        if (id) testRuns.add(id);
      }
    };
  };
  child.stdout.on("data", collect(process.stdout));
  child.stderr.on("data", collect(process.stderr));
  return new Promise<number>((resolve) =>
    child.on("close", (code) => resolve(code ?? 1)),
  );
}

function run(command: string, args: string[]) {
  console.log(`[check-deploy-safe] ${command} ${args.join(" ")}`);
  return (
    spawnSync(command, args, { cwd: worktree, stdio: "inherit" }).status ?? 1
  );
}
