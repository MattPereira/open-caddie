#!/usr/bin/env node
import { execFile } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

import { countLines, retroBatch, summarizeBatch } from "./batch.ts";
import { listRunMentions, loadFacts } from "./facts.ts";
import { type Usage, langfuseServer, readUsage } from "./usage.ts";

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
  let inCovered = false;
  for (const line of frontMatter[1].split(/\r?\n/)) {
    if (/^\S/.test(line)) {
      const coveredKey = /^(?:runs|skipped):(.*)$/.exec(line);
      inCovered = Boolean(coveredKey);
      for (const [run] of coveredKey?.[1].matchAll(/\d+\/\d+/g) ?? []) {
        runs.push(run);
      }
      continue;
    }
    const item = inCovered && /^\s+-\s+["']?(\d+\/\d+)["']?\s*$/.exec(line);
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

type RunResult = { startedAt: string; conclusion: string };

export type WorkflowRun = {
  id: string;
  workflow: string;
  title: string;
  runCount: number;
  checkSuiteId: string;
  latestRun: RunResult;
};

type RunToCheck = { workflowRun: WorkflowRun; n: number };

export const runsToCheck = (
  workflowRuns: WorkflowRun[],
  retroPages: string[],
): RunToCheck[] => {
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

const hasUploadStep = (stepNames: string[]): boolean =>
  stepNames.some((name) => UPLOAD_STEP.test(name));

export const runsToRetro = (
  listed: ListedRun[],
  repoUrl: string,
  now: Date,
): RemoteAfkRun[] =>
  listed
    .filter((run) => hasUploadStep(run.stepNames))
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

export const parseRunsArgs = (args: string[]): { count: boolean } => {
  const unknown = args.filter((arg) => arg !== "--count");
  if (unknown.length > 0) {
    throw new Error(`runs.ts takes only --count, not ${unknown.join(" ")}.`);
  }
  return { count: args.includes("--count") };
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

export type Gh = (args: string[]) => Promise<string>;

const gh: Gh = (args) =>
  new Promise((resolve, reject) => {
    execFile("gh", args, { maxBuffer: 1 << 28 }, (error, stdout, stderr) => {
      if (error) {
        reject(
          new Error(
            `gh ${args.join(" ")} failed:\n${stderr || error.message}`,
          ),
        );
      } else {
        resolve(stdout);
      }
    });
  });

const jsonLines = <T>(output: string): T[] =>
  output
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as T);

const listWorkflowRuns = async (since: string): Promise<WorkflowRun[]> => {
  const byWorkflow = await Promise.all(
    AGENT_WORKFLOWS.map(async (workflow) =>
      jsonLines<Omit<WorkflowRun, "workflow">>(
        await gh([
          "api",
          "--paginate",
          `repos/{owner}/{repo}/actions/workflows/agent-${workflow}.yml/runs?per_page=100&status=completed&created=>=${since}`,
          "--jq",
          '.workflow_runs[] | select(.conclusion != "skipped") | {id: (.id | tostring), title: .display_title, runCount: .run_attempt, checkSuiteId: .check_suite_node_id, latestRun: {startedAt: .run_started_at, conclusion}}',
        ]),
      ).map((run) => ({ ...run, workflow })),
    ),
  );
  return byWorkflow.flat();
};

const listRun = async (
  { workflowRun, n }: RunToCheck,
  gh: Gh,
): Promise<ListedRun> => {
  const path = `repos/{owner}/{repo}/actions/runs/${workflowRun.id}/attempts/${n}`;
  const { startedAt, conclusion } =
    workflowRun.runCount === 1
      ? workflowRun.latestRun
      : (JSON.parse(
          await gh([
            "api",
            path,
            "--jq",
            "{startedAt: .run_started_at, conclusion: .conclusion}",
          ]),
        ) as RunResult);
  const jobs = await gh([
    "api",
    "--paginate",
    `${path}/jobs?per_page=100`,
    "--jq",
    ".jobs[].steps[]?.name",
  ]);
  const stepNames = jobs.split("\n").filter(Boolean);
  return { workflowRun, n, startedAt, conclusion, stepNames };
};

const MAX_LOOKUPS_AT_ONCE = 8;

const lookUpAll = async <T, R>(
  items: T[],
  lookUp: (item: T) => Promise<R>,
): Promise<R[]> => {
  const results: R[] = [];
  const queue = items.entries();
  let failed = false;
  const lookUpFromQueue = async () => {
    for (const [i, item] of queue) {
      if (failed) return;
      try {
        results[i] = await lookUp(item);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  };
  await Promise.all(
    Array.from({ length: MAX_LOOKUPS_AT_ONCE }, lookUpFromQueue),
  );
  return results;
};

export const listRuns = (
  toCheck: RunToCheck[],
  gh: Gh,
): Promise<ListedRun[]> => lookUpAll(toCheck, (run) => listRun(run, gh));

const runKey = ({ workflowRun, n }: RunToCheck): string =>
  `${workflowRun.id}/${n}`;

const ARTIFACT_NAME = /^remote-(?:afk|agent)-run\..+\.(\d+)$/;

const listRunsWithArtifact = async (gh: Gh): Promise<Set<string>> => {
  const artifacts = jsonLines<{ runId: string; name: string }>(
    await gh([
      "api",
      "--paginate",
      "repos/{owner}/{repo}/actions/artifacts?per_page=100",
      "--jq",
      ".artifacts[] | {runId: (.workflow_run.id | tostring), name}",
    ]),
  );
  return new Set(
    artifacts.flatMap(({ runId, name }) => {
      const n = ARTIFACT_NAME.exec(name)?.[1];
      return n ? [`${runId}/${n}`] : [];
    }),
  );
};

type Page<T> = { pageInfo: { hasNextPage: boolean }; nodes: T[] };
type CheckSuite = {
  id: string;
  checkRuns: Page<{ steps: Page<{ name: string }> | null }>;
};

const CHECK_SUITES_QUERY = `query($ids: [ID!]!) {
  nodes(ids: $ids) {
    ... on CheckSuite {
      id
      checkRuns(first: 20, filterBy: {checkType: ALL}) {
        pageInfo { hasNextPage }
        nodes {
          steps(first: 60) { pageInfo { hasNextPage } nodes { name } }
        }
      }
    }
  }
}`;
const CHECK_SUITES_PER_CALL = 25;

const hasNoUploadStep = ({ checkRuns }: CheckSuite): boolean =>
  !checkRuns.pageInfo.hasNextPage &&
  checkRuns.nodes.every(
    ({ steps }) =>
      steps !== null &&
      !steps.pageInfo.hasNextPage &&
      !hasUploadStep(steps.nodes.map((step) => step.name)),
  );

const listSuitesWithoutUpload = async (
  suiteIds: string[],
  gh: Gh,
): Promise<Set<string>> => {
  const batches = Array.from(
    { length: Math.ceil(suiteIds.length / CHECK_SUITES_PER_CALL) },
    (_, i) =>
      suiteIds.slice(i * CHECK_SUITES_PER_CALL, (i + 1) * CHECK_SUITES_PER_CALL),
  );
  const suites = await lookUpAll(batches, async (ids) => {
    const response = JSON.parse(
      await gh([
        "api",
        "graphql",
        "-f",
        `query=${CHECK_SUITES_QUERY}`,
        ...ids.flatMap((id) => ["-f", `ids[]=${id}`]),
      ]),
    ) as { data: { nodes: (CheckSuite | null)[] } };
    return response.data.nodes.filter((suite) => suite !== null);
  });
  return new Set(
    suites
      .flat()
      .filter(hasNoUploadStep)
      .map((suite) => suite.id),
  );
};

export const listAgentRuns = async (
  toCheck: RunToCheck[],
  gh: Gh,
): Promise<{ listed: ListedRun[]; withoutArtifact: ListedRun[] }> => {
  const withArtifact = await listRunsWithArtifact(gh);
  const hasArtifact = (run: RunToCheck) => withArtifact.has(runKey(run));
  const suiteIds = toCheck
    .filter((run) => !hasArtifact(run))
    .map((run) => run.workflowRun.checkSuiteId);
  const withoutUpload = await listSuitesWithoutUpload(
    [...new Set(suiteIds)],
    gh,
  );
  const listed = await listRuns(
    toCheck.filter(
      (run) =>
        hasArtifact(run) || !withoutUpload.has(run.workflowRun.checkSuiteId),
    ),
    gh,
  );
  return {
    listed,
    withoutArtifact: listed.filter(
      (run) => hasUploadStep(run.stepNames) && !hasArtifact(run),
    ),
  };
};

const mainCheckout = (): Promise<string> =>
  new Promise((resolve, reject) => {
    execFile(
      "git",
      ["rev-parse", "--path-format=absolute", "--git-common-dir"],
      (error, stdout) =>
        error ? reject(error) : resolve(dirname(stdout.trim())),
    );
  });

const usageOrNull = async (
  runs: RemoteAfkRun[],
  now: Date,
): Promise<Map<string, Usage> | null> => {
  try {
    const config = JSON.parse(
      readFileSync(join(homedir(), ".claude.json"), "utf8"),
    );
    const server = langfuseServer(config, await mainCheckout());
    return await readUsage(runs, server, fetch, now);
  } catch (error) {
    console.warn(
      `Warning: Langfuse can't be reached (${(error as Error).message}), so this choice leaves out context, cost and missing traces.`,
    );
    return null;
  }
};

async function main() {
  const { count } = parseRunsArgs(process.argv.slice(2));
  const retroPages = readRetroPages(retrosDir(homedir()));
  const now = new Date();
  const since = listedSince(now);
  const repoUrl = (
    await gh(["repo", "view", "--json", "url", "--jq", ".url"])
  ).trim();
  const [{ listed, withoutArtifact }, mentions] = await Promise.all([
    listWorkflowRuns(since).then((workflowRuns) =>
      listAgentRuns(runsToCheck(workflowRuns, retroPages), gh),
    ),
    listRunMentions(since, gh),
  ]);
  for (const run of withoutArtifact) {
    console.warn(
      `Warning: ${runKey(run)} (${run.workflowRun.workflow}) ran an agent but has no artifact, so its upload failed. It still counts as waiting.`,
    );
  }
  const runs = runsToRetro(listed, repoUrl, now);
  if (runs.length === 0 && !count) {
    console.log("Every Remote AFK run is retroed.");
    return;
  }
  const [loaded, usageOf] = await Promise.all([
    loadFacts(runs, mentions, gh),
    usageOrNull(runs, now),
  ]);
  const facts = {
    ...loaded,
    usageOf,
    uploadFailed: new Set(withoutArtifact.map(runKey)),
  };
  if (count) {
    for (const line of countLines(runs, facts)) console.log(line);
    return;
  }
  for (const line of summarizeBatch(retroBatch(runs, facts))) {
    console.log(line);
  }
  for (const warning of expiryWarnings(runs, now)) {
    console.warn(`Warning: ${warning}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  await main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
