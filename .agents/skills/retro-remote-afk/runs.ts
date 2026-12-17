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
      `No Retro pages at ${dir}, so every run would look new. Clone the private home repo, which holds the Chief of Staff wiki, to ~/Code/home first.`,
    );
  }
  return readdirSync(dir)
    .filter((name) => name.endsWith(".md"))
    .map((name) => readFileSync(join(dir, name), "utf8"));
};

export const retroedRuns = (retroPage: string): string[] => {
  const frontMatter = /^---\r?\n([\s\S]*?)\r?\n---(\r?\n|$)/.exec(retroPage);
  if (!frontMatter) return [];
  const runs: string[] = [];
  let inRuns = false;
  for (const line of frontMatter[1].split(/\r?\n/)) {
    if (/^\S/.test(line)) {
      const runsKey = /^runs:(.*)$/.exec(line);
      inRuns = Boolean(runsKey);
      for (const [run] of runsKey?.[1].matchAll(/\d+\/\d+/g) ?? []) {
        runs.push(run);
      }
      continue;
    }
    const item = inRuns && /^\s+-\s+["']?(\d+\/\d+)["']?\s*$/.exec(line);
    if (item) runs.push(item[1]);
  }
  return runs;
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
  runCount: number;
};

export const runsToCheck = (
  workflowRuns: WorkflowRun[],
  retroPages: string[],
): { workflowRun: WorkflowRun; n: number }[] => {
  const retroed = new Set(retroPages.flatMap(retroedRuns));
  return workflowRuns.flatMap((workflowRun) =>
    Array.from({ length: workflowRun.runCount }, (_, i) => i + 1)
      .filter((n) => !retroed.has(`${workflowRun.id}/${n}`))
      .map((n) => ({ workflowRun, n })),
  );
};

export type ListedRun = {
  workflowRun: WorkflowRun;
  n: number;
  startedAt: string;
  conclusion: string;
  stepNames: string[];
};

type ReadFrom =
  | { readFrom: "langfuse" }
  | { readFrom: "artifact"; why: string };

export type RemoteAfkRun = {
  runId: string;
  id: string;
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
  listed: ListedRun,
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

export const runsToRetro = (
  listed: ListedRun[],
  repoUrl: string,
  now: Date,
): RemoteAfkRun[] =>
  listed
    .filter((run) => run.stepNames.some((name) => UPLOAD_STEP.test(name)))
    .toSorted((a, b) => b.startedAt.localeCompare(a.startedAt))
    .map((listed) => ({
      runId: listed.workflowRun.id,
      id: `${listed.workflowRun.id}/${listed.n}`,
      workflow: listed.workflowRun.workflow,
      title: listed.workflowRun.title,
      startedAt: listed.startedAt,
      conclusion: listed.conclusion,
      url: `${repoUrl}/actions/runs/${listed.workflowRun.id}/attempts/${listed.n}`,
      ...readFrom(listed, now),
    }));

export const summarizeRun = (run: RemoteAfkRun): string => {
  const read =
    run.readFrom === "langfuse"
      ? `Langfuse, tag run:${run.id}`
      : `artifact (${run.why}): pull.ts ${run.runId}`;
  return `${run.id} ${run.workflow}, ${run.title}: ${run.conclusion}, ${run.startedAt}. ${run.url}\n  read from ${read}`;
};

const ARTIFACT_RETENTION_DAYS = 90;
const EXPIRY_WARNING_DAYS = 14;

export const listedSince = (now: Date): string =>
  new Date(now.getTime() - ARTIFACT_RETENTION_DAYS * DAY_MS)
    .toISOString()
    .slice(0, 10);

export const expiryWarnings = (
  runs: RemoteAfkRun[],
  now: Date,
): string[] =>
  runs
    .filter(
      (run) =>
        new Date(run.startedAt).getTime() +
          (ARTIFACT_RETENTION_DAYS - EXPIRY_WARNING_DAYS) * DAY_MS <=
        now.getTime(),
    )
    .map(
      (run) =>
        `${run.id} (${run.workflow}) started ${run.startedAt}: its artifact expires ${ARTIFACT_RETENTION_DAYS} days after. Retro it before then.`,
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

const listWorkflowRuns = (since: string): WorkflowRun[] =>
  AGENT_WORKFLOWS.flatMap((workflow) =>
    jsonLines<Omit<WorkflowRun, "workflow">>(
      gh([
        "api",
        "--paginate",
        `repos/{owner}/{repo}/actions/workflows/agent-${workflow}.yml/runs?per_page=100&status=completed&created=>=${since}`,
        "--jq",
        '.workflow_runs[] | select(.conclusion != "skipped") | {id: (.id | tostring), title: .display_title, runCount: .run_attempt}',
      ]),
    ).map((run) => ({ ...run, workflow })),
  );

const listRun = (workflowRun: WorkflowRun, n: number): ListedRun => {
  const path = `repos/{owner}/{repo}/actions/runs/${workflowRun.id}/attempts/${n}`;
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
  return { workflowRun, n, startedAt, conclusion, stepNames };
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
  const listed = runsToCheck(listWorkflowRuns(listedSince(now)), retroPages).map(
    ({ workflowRun, n }) => listRun(workflowRun, n),
  );
  const runs = runsToRetro(listed, repoUrl, now);
  if (runs.length === 0) {
    console.log("Every Remote AFK run is retroed.");
    return;
  }
  console.log(`${runs.length} Remote AFK run(s) no Retro covers:`);
  for (const run of runs) console.log(summarizeRun(run));
  for (const warning of expiryWarnings(runs, now)) {
    console.warn(`Warning: ${warning}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
