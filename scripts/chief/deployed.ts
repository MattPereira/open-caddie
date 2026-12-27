#!/usr/bin/env node
import { execFile } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

interface Deploy {
  readStates(): Promise<string[]>;
  sleep(): Promise<void>;
  now(): number;
}

const GIVE_UP_AFTER_MINUTES = 10;
const POLL_SECONDS = 10;
const COMMAND_TIMEOUT_MS = 30_000;
const FINAL_STATES = ["success", "failure", "error"];
const COUNT_TIMEOUT_SECONDS = 45;
const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));

export async function watchDeploy(
  sha: string,
  { readStates, sleep, now }: Deploy,
): Promise<{ finished: boolean; line: string }> {
  const giveUpAt = now() + GIVE_UP_AFTER_MINUTES * 60_000;
  let last = "";
  for (let isFirst = true; isFirst || now() < giveUpAt; isFirst = false) {
    if (!isFirst) await sleep();
    try {
      const states = await readStates();
      const final = states.find((state) => FINAL_STATES.includes(state));
      if (final) return { finished: true, line: `deploy ${sha} ${final}` };
      last = states[0] ?? "no Production deployment";
    } catch (error) {
      last = (error as Error).message;
    }
  }
  return {
    finished: false,
    line: `deploy ${sha} not finished after ${GIVE_UP_AFTER_MINUTES} minutes: ${last}`,
  };
}

const exec = promisify(execFile);

function whyItFailed(error: unknown, timeoutSeconds: number) {
  const { killed, stderr, message } = error as Error & {
    killed?: boolean;
    stderr?: string;
  };
  return killed
    ? `it took over ${timeoutSeconds} seconds`
    : stderr?.trim() || message;
}

type Count = () => Promise<{ stdout: string; stderr: string }>;

const countRuns: Count = () =>
  exec("pnpm", ["--silent", "retro:count"], {
    cwd: REPO_ROOT,
    timeout: COUNT_TIMEOUT_SECONDS * 1000,
  });

export async function retroCount(count: Count = countRuns): Promise<string> {
  try {
    const { stdout, stderr } = await count();
    return `${stdout}${stderr}`.trim();
  } catch (error) {
    return `Couldn't count the Remote AFK runs waiting for a Retro: ${whyItFailed(error, COUNT_TIMEOUT_SECONDS)}`;
  }
}

interface PullRequest {
  number: number;
  state: string;
}

interface Worktrees {
  listWorktrees(): Promise<string>;
  pullRequests(branch: string): Promise<PullRequest[]>;
}

const FINISHED_PR_STATES = ["MERGED", "CLOSED"];

function linkedBranches(porcelain: string) {
  const [, ...linked] = porcelain.split("\n\n");
  return linked.flatMap((entry) => {
    const [first = "", ...rest] = entry.split("\n");
    const branch = rest.find((line) => line.startsWith("branch refs/heads/"));
    return branch
      ? [
          {
            path: first.slice("worktree ".length),
            branch: branch.slice("branch refs/heads/".length),
          },
        ]
      : [];
  });
}

export async function worktreesToRemove({
  listWorktrees,
  pullRequests,
}: Worktrees): Promise<string[]> {
  try {
    const worktrees = linkedBranches(await listWorktrees());
    const lines = await Promise.all(
      worktrees.map(async ({ path, branch }) => {
        const [latest] = await pullRequests(branch);
        return latest && FINISHED_PR_STATES.includes(latest.state)
          ? [
              `Remove worktree ${path}: PR #${latest.number} ${latest.state.toLowerCase()}`,
            ]
          : [];
      }),
    );
    return lines.flat();
  } catch (error) {
    return [
      `Couldn't check for worktrees to remove: ${whyItFailed(error, COMMAND_TIMEOUT_MS / 1000)}`,
    ];
  }
}

async function listWorktrees(): Promise<string> {
  const { stdout } = await exec("git", ["worktree", "list", "--porcelain"], {
    cwd: REPO_ROOT,
    timeout: COMMAND_TIMEOUT_MS,
  });
  return stdout;
}

async function pullRequests(branch: string): Promise<PullRequest[]> {
  const { stdout } = await exec(
    "gh",
    [
      "pr",
      "list",
      "--state",
      "all",
      "--head",
      branch,
      "--json",
      "number,state",
    ],
    { cwd: REPO_ROOT, timeout: COMMAND_TIMEOUT_MS },
  );
  return JSON.parse(stdout) as PullRequest[];
}

async function ghLines(path: string, jq: string): Promise<string[]> {
  const { stdout } = await exec("gh", ["api", path, "--jq", jq], {
    timeout: COMMAND_TIMEOUT_MS,
  });
  return stdout.split("\n").filter(Boolean);
}

async function readStates(sha: string): Promise<string[]> {
  const deployments = "repos/{owner}/{repo}/deployments";
  const [id] = await ghLines(
    `${deployments}?environment=Production&sha=${sha}`,
    ".[0].id // empty",
  );
  return id ? ghLines(`${deployments}/${id}/statuses`, ".[].state") : [];
}

async function main() {
  const [sha, ...extra] = process.argv.slice(2);
  if (extra.length > 0 || !/^[0-9a-f]{40}$/.test(sha ?? ""))
    throw new Error("Usage: pnpm chief:deployed <full commit sha>");
  const { finished, line } = await watchDeploy(sha, {
    readStates: () => readStates(sha),
    sleep: () => delay(POLL_SECONDS * 1000),
    now: Date.now,
  });
  console.log(line);
  console.log(await retroCount());
  for (const leftover of await worktreesToRemove({
    listWorktrees,
    pullRequests,
  }))
    console.log(leftover);
  if (!finished) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href)
  await main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
