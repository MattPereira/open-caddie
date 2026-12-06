import { execFileSync, spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// Production runs origin/main's code on this branch's schema from the moment
// Vercel migrates until the new build is live, and for good if the build
// fails. This runs main's own .db tests on this branch's migrations to prove
// that pairing works. TEST_DATABASE_URL only: the db project refuses non-local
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

const root = git("rev-parse", "--show-toplevel")[0];
const worktree = mkdtempSync(path.join(tmpdir(), "open-caddie-live-"));

// Ctrl-C reaches the child too; staying alive until it exits lets vitest drop
// its test databases and the finally below remove the worktree.
process.on("SIGINT", () => {});
process.on("SIGTERM", () => {});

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

  status = run("pnpm", ["install", "--frozen-lockfile", "--prefer-offline"]);
  if (status === 0) status = await testIntegration();
} finally {
  // A run normally drops its own databases, but main's lifecycle tests spawn
  // nested runs that leak theirs when those tests fail.
  for (const id of testRuns) run("pnpm", ["--silent", "test:db:cleanup", id]);
  spawnSync("git", ["worktree", "remove", "--force", worktree]);
  rmSync(worktree, { recursive: true, force: true });
}

if (status !== 0) {
  console.error(
    [
      `${BASE}'s .db tests fail on this branch's migrations: production would break between migrate and deploy.`,
      "Split the migration: .agents/skills/database-migrations/SKILL.md, Breaking statements.",
    ].join("\n"),
  );
}
process.exit(status);

// Streams the output while collecting every test run id the db setup prints.
async function testIntegration() {
  console.log("[check-live] pnpm test:integration");
  const child = spawn("pnpm", ["test:integration"], {
    cwd: worktree,
    stdio: ["inherit", "pipe", "pipe"],
  });
  const collect = (out: NodeJS.WriteStream) => {
    let partial = "";
    return (chunk: Buffer) => {
      out.write(chunk);
      const lines = (partial + chunk.toString()).split("\n");
      partial = lines.pop() ?? "";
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
  console.log(`[check-live] ${command} ${args.join(" ")}`);
  return (
    spawnSync(command, args, { cwd: worktree, stdio: "inherit" }).status ?? 1
  );
}
