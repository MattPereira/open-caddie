import type { Facts, IssuesByRun, PullFacts } from "./facts.ts";
import type { RemoteAfkRun } from "./runs.ts";

export const summarizeRun = (run: RemoteAfkRun): string => {
  const read =
    run.readFrom === "langfuse"
      ? `Langfuse, tag run:${run.id}`
      : `artifact (${run.why}): pnpm retro:pull ${run.runId}`;
  return `${run.id} ${run.workflow}, ${run.title}: ${run.conclusion}, ${run.startedAt}. ${run.url}\n  read from ${read}`;
};

export type RetroGroup = { issue?: number; runs: RemoteAfkRun[] };

type ReadGroup = RetroGroup & { reasons: string[] };

export type RetroBatch = {
  groups: ReadGroup[];
  skipped: RetroGroup[];
  waiting: number;
  clean: number;
};

const MAX_BATCH_GROUPS = 3;
const RETRO_AT = 6;
const CLEAN_SAMPLE_ONE_IN = 5;
const MAX_CONTEXT = 150_000;
const MAX_COST_OVER_MEDIAN = 2;

const groupByIssue = (
  runs: RemoteAfkRun[],
  issuesOf: IssuesByRun,
): RetroGroup[] => {
  const groups = new Map<string, RetroGroup>();
  const oldestFirst = runs.toSorted((a, b) =>
    a.startedAt.localeCompare(b.startedAt),
  );
  for (const run of oldestFirst) {
    const issues = issuesOf.get(run.runId) ?? [];
    const issue = issues.length === 1 ? issues[0] : undefined;
    const key = issue === undefined ? `run ${run.id}` : `issue ${issue}`;
    const group = groups.get(key) ?? { issue, runs: [] };
    group.runs.push(run);
    groups.set(key, group);
  }
  return [...groups.values()];
};

const costKind = ({ workflow }: RemoteAfkRun): string =>
  workflow === "implement-spec" ? "implement" : workflow;

const median = (values: number[]): number => {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
};

const medianCosts = (
  runs: RemoteAfkRun[],
  { usageOf }: Facts,
): Map<string, number> => {
  const costs = new Map<string, number[]>();
  for (const run of runs) {
    const usage = usageOf?.get(run.id);
    if (!usage) continue;
    costs.set(costKind(run), [...(costs.get(costKind(run)) ?? []), usage.cost]);
  }
  return new Map([...costs].map(([kind, all]) => [kind, median(all)]));
};

const usageReasons = (
  run: RemoteAfkRun,
  { usageOf }: Facts,
  medians: Map<string, number>,
): string[] => {
  if (usageOf === null) return [];
  const usage = usageOf.get(run.id);
  if (!usage) {
    return run.readFrom === "langfuse" ? [`${run.workflow} has no trace`] : [];
  }
  const reasons: string[] = [];
  if (usage.context > MAX_CONTEXT) {
    reasons.push(
      `${run.workflow} context ${(usage.context / 1000).toFixed(1)}k`,
    );
  }
  const usual = medians.get(costKind(run)) ?? usage.cost;
  if (usage.cost > MAX_COST_OVER_MEDIAN * usual) {
    reasons.push(
      `${run.workflow} cost $${usage.cost.toFixed(2)}, over twice the median $${usual.toFixed(2)}`,
    );
  }
  return reasons;
};

const runReasons = (
  run: RemoteAfkRun,
  facts: Facts,
  medians: Map<string, number>,
): string[] => {
  const review = facts.reviewOf.get(run.runId);
  return [
    run.conclusion !== "success" &&
      `${run.workflow} ended in ${run.conclusion}`,
    !run.id.endsWith("/1") && `${run.workflow} was rerun`,
    review?.requestedChanges && "review requested changes",
    facts.uploadFailed.has(run.id) && `${run.workflow} upload failed`,
    ...usageReasons(run, facts, medians),
  ].filter((reason) => typeof reason === "string");
};

const pullsOfGroup = (
  { runs }: RetroGroup,
  { pullsOf }: Facts,
): PullFacts[] => {
  const pulls = runs.flatMap((run) => pullsOf.get(run.runId) ?? []);
  return [...new Map(pulls.map((pull) => [pull.number, pull])).values()];
};

const outcomeReasons = (group: RetroGroup, facts: Facts): string[] => {
  const isAfterStart = (at: string, run: RemoteAfkRun | undefined) =>
    run !== undefined && new Date(at) >= new Date(run.startedAt);
  const isSince = (at: string) => isAfterStart(at, group.runs[0]);
  const firstBuildOrReview = group.runs.find(
    (run) => run.workflow !== "explore",
  );
  const pulls = pullsOfGroup(group, facts);
  const issues = group.runs.flatMap(
    (run) => facts.issuesOf.get(run.runId) ?? [],
  );
  const labelled = [
    ...issues.flatMap((issue) => facts.labelsOf.get(issue) ?? []),
    ...pulls.flatMap((pull) => pull.labelled),
  ];
  const wasLabelled = (name: string, run: RemoteAfkRun | undefined) =>
    labelled.some(
      (label) => label.name === name && isAfterStart(label.at, run),
    );
  return [
    ...pulls
      .filter((pull) => pull.personCommits.some(isSince))
      .map((pull) => `a person committed to PR #${pull.number}`),
    ...pulls
      .filter((pull) => pull.state === "CLOSED")
      .map((pull) => `PR #${pull.number} closed unmerged`),
    ...(wasLabelled("agent:blocked", group.runs[0])
      ? ["labelled agent:blocked"]
      : []),
    ...(wasLabelled("needs-a-human", firstBuildOrReview)
      ? ["labelled needs-a-human"]
      : []),
  ];
};

const isSampled = ({ runs }: RetroGroup): boolean =>
  Number(runs[0].runId) % CLEAN_SAMPLE_ONE_IN === 0;

type ClassifiedGroup = ReadGroup & { isSettled: boolean };

const classifyGroups = (
  runs: RemoteAfkRun[],
  facts: Facts,
): ClassifiedGroup[] => {
  const medians = medianCosts(runs, facts);
  return groupByIssue(runs, facts.issuesOf).map((group) => {
    const matched = [
      ...new Set([
        ...group.runs.flatMap((run) => runReasons(run, facts, medians)),
        ...outcomeReasons(group, facts),
      ]),
    ];
    const isSettled =
      matched.length > 0 ||
      pullsOfGroup(group, facts).every((pull) => pull.state !== "OPEN");
    const reasons =
      matched.length === 0 && isSettled && isSampled(group)
        ? ["clean sample"]
        : matched;
    return { ...group, reasons, isSettled };
  });
};

const countRuns = (groups: RetroGroup[]): number =>
  groups.reduce((sum, group) => sum + group.runs.length, 0);

const isRead = ({ reasons }: ClassifiedGroup): boolean => reasons.length > 0;

export const retroBatch = (runs: RemoteAfkRun[], facts: Facts): RetroBatch => {
  const batch: RetroBatch = { groups: [], skipped: [], waiting: 0, clean: 0 };
  for (const classified of classifyGroups(runs, facts)) {
    const { reasons, isSettled, ...group } = classified;
    const isFull = batch.groups.length === MAX_BATCH_GROUPS;
    if (isRead(classified)) {
      if (isFull) batch.waiting += group.runs.length;
      else batch.groups.push({ ...group, reasons });
    } else if (isFull || !isSettled) batch.clean += group.runs.length;
    else batch.skipped.push(group);
  }
  return batch;
};

export const countLines = (runs: RemoteAfkRun[], facts: Facts): string[] => {
  const toRead = countRuns(classifyGroups(runs, facts).filter(isRead));
  return [
    `${toRead} Remote AFK runs waiting for a Retro, ${runs.length - toRead} clean.`,
    ...(toRead >= RETRO_AT ? ["Start a Retro"] : []),
  ];
};

const describeSkipped = ({ issue, runs }: RetroGroup): string =>
  issue === undefined
    ? `No single issue: ${runs.map((run) => `${run.id} ${run.workflow}, ${run.title}`).join("; ")}`
    : `Issue #${issue}: ${runs.map((run) => `${run.id} ${run.workflow}`).join(", ")}`;

export const summarizeBatch = ({
  groups,
  skipped,
  waiting,
  clean,
}: RetroBatch): string[] => {
  if (groups.length === 0) {
    return [
      `No Remote AFK run needs reading. ${countRuns(skipped) + clean} clean so far, left for the next Retro to skip.`,
    ];
  }
  return [
    `This Retro reads ${countRuns(groups)} Remote AFK run(s), oldest issue first:`,
    ...groups.flatMap((group) => [
      `${
        group.issue === undefined
          ? "No single issue, a group of its own"
          : `Issue #${group.issue}`
      }, read because: ${group.reasons.join("; ")}`,
      ...group.runs.map(summarizeRun),
    ]),
    ...(skipped.length > 0
      ? [
          `Skipped as clean, ${countRuns(skipped)} run(s):`,
          ...skipped.map(describeSkipped),
        ]
      : []),
    `${waiting} more waiting for the next Retro, and ${clean} clean so far.`,
  ];
};
