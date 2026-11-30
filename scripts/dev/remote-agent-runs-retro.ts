import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import {
  REMOTE_AGENT_RUNS_DIR,
  type RemoteAgentRunArtifact,
  type RemoteAgentRunManifest,
  USAGE,
  ageIdentityPath,
  parseRemoteAgentRunsArgs,
  parseArtifactName,
  retroPrompt,
  selectRunIds,
} from "./remote-agent-runs";

const gh = (args: string[]): string => {
  const result = spawnSync("gh", args, {
    encoding: "utf8",
    maxBuffer: 1 << 28,
  });
  if (result.status !== 0) {
    throw new Error(`gh ${args.join(" ")} failed:\n${result.stderr}`);
  }
  return result.stdout;
};

const listArtifacts = (): RemoteAgentRunArtifact[] =>
  gh([
    "api",
    "--paginate",
    "repos/{owner}/{repo}/actions/artifacts?per_page=100",
    "--jq",
    '.artifacts[] | select(.expired | not) | select(.name | startswith("remote-agent-run.")) | {name, runId: (.workflow_run.id | tostring), createdAt: .created_at}',
  ])
    .split("\n")
    .filter(Boolean)
    .flatMap((line) => {
      const artifact = JSON.parse(line) as Omit<
        RemoteAgentRunArtifact,
        "workflow" | "job"
      >;
      const parsed = parseArtifactName(artifact.name);
      return parsed ? [{ ...artifact, ...parsed }] : [];
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

// One directory per artifact: .remote-agent-runs/<run-id>/remote-agent-run.<workflow>.<job>.<attempt>/
const download = (runId: string): string[] => {
  const runDir = join(REMOTE_AGENT_RUNS_DIR, runId);
  if (!existsSync(runDir)) {
    const result = spawnSync(
      "gh",
      [
        "run",
        "download",
        runId,
        "--pattern",
        "remote-agent-run.*",
        "--dir",
        runDir,
      ],
      { stdio: "inherit" },
    );
    if (result.status !== 0) {
      rmSync(runDir, { recursive: true, force: true });
      console.error(
        `Skipping run ${runId}: no Remote Agent Run artifact to download.`,
      );
      return [];
    }
  }
  return readdirSync(runDir)
    .filter((name) => existsSync(join(runDir, name, "manifest.json")))
    .map((name) => join(runDir, name));
};

const identity = ageIdentityPath(process.env, homedir());

// Encrypted by .github/actions/upload-remote-agent-run. Extracts to a temp
// directory first, so an interrupted run never leaves a partial sessions/
// that later runs would take as complete.
const decrypt = (dir: string): void => {
  const encrypted = join(dir, "sessions.tar.gz.age");
  if (existsSync(join(dir, "sessions")) || !existsSync(encrypted)) return;
  if (!existsSync(identity)) {
    throw new Error(
      `No age key at ${identity} to decrypt ${encrypted}. Set REMOTE_AGENT_RUNS_AGE_KEY, or see docs/agents/remote-agent-runs.md.`,
    );
  }
  if (spawnSync("age", ["--version"]).error) {
    throw new Error(
      "age is not installed: https://github.com/FiloSottile/age#installation",
    );
  }
  const temp = mkdtempSync(join(dir, ".decrypting-"));
  try {
    const result = spawnSync(
      "bash",
      [
        "-o",
        "pipefail",
        "-c",
        'age -d -i "$1" "$2" | tar -xzf - -C "$3"',
        "decrypt",
        identity,
        encrypted,
        temp,
      ],
      { stdio: "inherit" },
    );
    if (result.status !== 0) throw new Error(`Could not decrypt ${encrypted}.`);
    renameSync(join(temp, "sessions"), join(dir, "sessions"));
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
};

let options;
try {
  options = parseRemoteAgentRunsArgs(process.argv.slice(2), new Date());
} catch (error) {
  console.error(`${(error as Error).message}\n\n${USAGE}`);
  process.exit(1);
}

const runIds = selectRunIds(
  options.runIds.length > 0 ? [] : listArtifacts(),
  options,
);
if (runIds.length === 0) {
  console.error("No Remote Agent Runs match.");
  process.exit(1);
}

const dirs = runIds.flatMap(download);
try {
  for (const dir of dirs) decrypt(dir);
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}

const runs = dirs.map((dir) => ({
  dir,
  manifest: JSON.parse(
    readFileSync(join(dir, "manifest.json"), "utf8"),
  ) as RemoteAgentRunManifest,
}));
console.log(`${runs.length} Remote Agent Run(s) in ${REMOTE_AGENT_RUNS_DIR}/:`);
for (const { dir } of runs) console.log(`  ${dir}`);

if (!options.pullOnly && runs.length > 0) {
  const result = spawnSync("claude", [retroPrompt(runs, options.prompt)], {
    stdio: "inherit",
  });
  process.exit(result.status ?? 1);
}
