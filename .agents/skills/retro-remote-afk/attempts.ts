#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const retrosDir = (home: string): string =>
  join(
    home,
    "Code",
    "home",
    "wiki",
    "solo",
    "open-caddie",
    "retros",
    "remote-afk",
  );

export const readRetroPages = (dir: string): string[] => {
  if (!existsSync(dir)) {
    throw new Error(
      `No Retro pages at ${dir}, so every run attempt would look new. Clone the private home repo, which holds the Chief of Staff wiki, to ~/Code/home first.`,
    );
  }
  return readdirSync(dir)
    .filter((name) => name.endsWith(".md"))
    .map((name) => readFileSync(join(dir, name), "utf8"));
};

export const retroedRunAttempts = (retroPage: string): string[] => {
  const frontMatter = /^---\r?\n([\s\S]*?)\r?\n---(\r?\n|$)/.exec(retroPage);
  if (!frontMatter) return [];
  const runAttempts: string[] = [];
  let inRuns = false;
  for (const line of frontMatter[1].split(/\r?\n/)) {
    if (/^\S/.test(line)) {
      const runs = /^runs:(.*)$/.exec(line);
      inRuns = Boolean(runs);
      for (const [runAttempt] of runs?.[1].matchAll(/\d+\/\d+/g) ?? []) {
        runAttempts.push(runAttempt);
      }
      continue;
    }
    const item = inRuns && /^\s+-\s+["']?(\d+\/\d+)["']?\s*$/.exec(line);
    if (item) runAttempts.push(item[1]);
  }
  return runAttempts;
};

export const AGENT_WORKFLOWS = [
  "explore",
  "implement",
  "implement-spec",
  "review",
] as const;

export type WorkflowRun = {
  id: string;
  workflow: string;
  title: string;
  attempts: number;
};

export const attemptsToCheck = (
  runs: WorkflowRun[],
  retroPages: string[],
): { run: WorkflowRun; attempt: number }[] => {
  const retroed = new Set(retroPages.flatMap(retroedRunAttempts));
  return runs.flatMap((run) =>
    Array.from({ length: run.attempts }, (_, i) => i + 1)
      .filter((attempt) => !retroed.has(`${run.id}/${attempt}`))
      .map((attempt) => ({ run, attempt })),
  );
};

export type ListedAttempt = {
  run: WorkflowRun;
  attempt: number;
  startedAt: string;
  conclusion: string;
  stepNames: string[];
};

type ReadFrom =
  | { readFrom: "langfuse" }
  | { readFrom: "artifact"; why: string };

export type RunAttempt = {
  runId: string;
  runAttempt: string;
  workflow: string;
  title: string;
  startedAt: string;
  conclusion: string;
  url: string;
} & ReadFrom;

const UPLOAD_STEP = /^Upload the Remote (AFK|Agent) run$/i;
const TRACE_STEP = /^Trace the Remote (AFK|Agent) run in Langfuse$/i;
const DAY_MS = 24 * 3_600_000;
const LANGFUSE_WINDOW_MS = 30 * DAY_MS;

const readFrom = (
  listed: ListedAttempt,
  now: Date,
): ReadFrom => {
  if (!listed.stepNames.some((name) => TRACE_STEP.test(name))) {
    return { readFrom: "artifact", why: "ran before tracing shipped" };
  }
  if (
    now.getTime() - new Date(listed.startedAt).getTime() >
    LANGFUSE_WINDOW_MS
  ) {
    return { readFrom: "artifact", why: "older than Langfuse's 30 days" };
  }
  return { readFrom: "langfuse" };
};

export const runAttempts = (
  listed: ListedAttempt[],
  repoUrl: string,
  now: Date,
): RunAttempt[] =>
  listed
    .filter((attempt) => attempt.stepNames.some((name) => UPLOAD_STEP.test(name)))
    .toSorted((a, b) => b.startedAt.localeCompare(a.startedAt))
    .map((attempt) => ({
      runId: attempt.run.id,
      runAttempt: `${attempt.run.id}/${attempt.attempt}`,
      workflow: attempt.run.workflow,
      title: attempt.run.title,
      startedAt: attempt.startedAt,
      conclusion: attempt.conclusion,
      url: `${repoUrl}/actions/runs/${attempt.run.id}/attempts/${attempt.attempt}`,
      ...readFrom(attempt, now),
    }));

export const attemptSummary = (attempt: RunAttempt): string => {
  const read =
    attempt.readFrom === "langfuse"
      ? `Langfuse, tag run:${attempt.runAttempt}`
      : `artifact (${attempt.why}): pull.ts ${attempt.runId}`;
  return `${attempt.runAttempt} ${attempt.workflow}, ${attempt.title}: ${attempt.conclusion}, ${attempt.startedAt}. ${attempt.url}\n  read from ${read}`;
};

const ARTIFACT_RETENTION_DAYS = 90;
const EXPIRY_WARNING_DAYS = 14;

export const listedSince = (now: Date): string =>
  new Date(now.getTime() - ARTIFACT_RETENTION_DAYS * DAY_MS)
    .toISOString()
    .slice(0, 10);

export const expiryWarnings = (
  attempts: RunAttempt[],
  now: Date,
): string[] =>
  attempts
    .filter(
      (attempt) =>
        new Date(attempt.startedAt).getTime() +
          (ARTIFACT_RETENTION_DAYS - EXPIRY_WARNING_DAYS) * DAY_MS <=
        now.getTime(),
    )
    .map(
      (attempt) =>
        `${attempt.runAttempt} (${attempt.workflow}) started ${attempt.startedAt}: its artifact expires ${ARTIFACT_RETENTION_DAYS} days after. Retro it before then.`,
    );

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

const jsonLines = <T>(output: string): T[] =>
  output
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as T);

const listRuns = (since: string): WorkflowRun[] =>
  AGENT_WORKFLOWS.flatMap((workflow) =>
    jsonLines<Omit<WorkflowRun, "workflow">>(
      gh([
        "api",
        "--paginate",
        `repos/{owner}/{repo}/actions/workflows/agent-${workflow}.yml/runs?per_page=100&status=completed&created=>=${since}`,
        "--jq",
        '.workflow_runs[] | select(.conclusion != "skipped") | {id: (.id | tostring), title: .display_title, attempts: .run_attempt}',
      ]),
    ).map((run) => ({ ...run, workflow })),
  );

const listAttempt = (run: WorkflowRun, attempt: number): ListedAttempt => {
  const path = `repos/{owner}/{repo}/actions/runs/${run.id}/attempts/${attempt}`;
  const { startedAt, conclusion } = JSON.parse(
    gh([
      "api",
      path,
      "--jq",
      "{startedAt: .run_started_at, conclusion: .conclusion}",
    ]),
  ) as { startedAt: string; conclusion: string };
  const stepNames = gh([
    "api",
    "--paginate",
    `${path}/jobs?per_page=100`,
    "--jq",
    ".jobs[].steps[]?.name",
  ])
    .split("\n")
    .filter(Boolean);
  return { run, attempt, startedAt, conclusion, stepNames };
};

function main() {
  let retroPages;
  try {
    retroPages = readRetroPages(retrosDir(homedir()));
  } catch (error) {
    console.error((error as Error).message);
    process.exit(1);
  }
  const now = new Date();
  const repoUrl = gh(["repo", "view", "--json", "url", "--jq", ".url"]).trim();
  const listed = attemptsToCheck(listRuns(listedSince(now)), retroPages).map(
    ({ run, attempt }) => listAttempt(run, attempt),
  );
  const attempts = runAttempts(listed, repoUrl, now);
  if (attempts.length === 0) {
    console.log("Every Remote AFK run is retroed.");
    return;
  }
  console.log(`${attempts.length} run attempt(s) no Retro covers:`);
  for (const attempt of attempts) console.log(attemptSummary(attempt));
  for (const warning of expiryWarnings(attempts, now)) {
    console.warn(`Warning: ${warning}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
