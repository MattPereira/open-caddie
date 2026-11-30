import { parseArgs } from "node:util";

export const AGENT_RUNS_DIR = ".agent-runs";

export const USAGE = `Usage: pnpm agent-runs:retro [run-id ...] [options]

  --last N           the N most recent Agent Runs (default 10; ignored with run ids)
  --since 7d         only runs since then: 12h, 7d, 2w or a date
  --workflow NAME    explore, implement, implement-spec or review (repeatable)
  --prompt TEXT      open the session with TEXT instead of /retro
  --pull-only        download, don't start claude`;

export type AgentRunsOptions = {
  runIds: string[];
  last: number;
  since?: Date;
  workflows: string[];
  prompt?: string;
  pullOnly: boolean;
};

export const parseSince = (value: string, now: Date): Date => {
  const relative = /^(\d+)([hdw])$/.exec(value);
  if (relative) {
    const hours = { h: 1, d: 24, w: 24 * 7 }[relative[2] as "h" | "d" | "w"];
    return new Date(now.getTime() - Number(relative[1]) * hours * 3_600_000);
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`--since: expected 12h, 7d, 2w or a date, got "${value}"`);
  }
  return date;
};

export const parseAgentRunsArgs = (
  argv: string[],
  now: Date,
): AgentRunsOptions => {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      last: { type: "string" },
      since: { type: "string" },
      workflow: { type: "string", multiple: true },
      prompt: { type: "string" },
      "pull-only": { type: "boolean", default: false },
    },
  });
  const last = Number(values.last ?? 10);
  if (!Number.isInteger(last) || last < 1) {
    throw new Error(
      `--last: expected a positive whole number, got "${values.last}"`,
    );
  }
  for (const id of positionals) {
    if (!/^\d+$/.test(id)) throw new Error(`Not a run id: "${id}"`);
  }
  return {
    runIds: positionals,
    last,
    since: values.since ? parseSince(values.since, now) : undefined,
    workflows: values.workflow ?? [],
    prompt: values.prompt,
    pullOnly: values["pull-only"],
  };
};

export type AgentRunArtifact = {
  name: string;
  runId: string;
  workflow: string;
  job: string;
  createdAt: string;
};

// Names come from .github/actions/upload-agent-run: agent-run.<workflow>.<job>.<attempt>
export const parseArtifactName = (
  name: string,
): { workflow: string; job: string } | undefined => {
  const match = /^agent-run\.([^.]+)\.([^.]+)\.\d+$/.exec(name);
  return match ? { workflow: match[1], job: match[2] } : undefined;
};

/** Run ids to fetch, newest first. Artifacts are expected newest first. */
export const selectRunIds = (
  artifacts: AgentRunArtifact[],
  options: AgentRunsOptions,
): string[] => {
  if (options.runIds.length > 0) return options.runIds;
  const ids: string[] = [];
  for (const artifact of artifacts) {
    if (
      options.workflows.length > 0 &&
      !options.workflows.includes(artifact.workflow)
    )
      continue;
    if (options.since && new Date(artifact.createdAt) < options.since) continue;
    if (!ids.includes(artifact.runId)) ids.push(artifact.runId);
    if (ids.length === options.last) break;
  }
  return ids;
};

export type AgentRunManifest = {
  workflow: string;
  job: string;
  runId: string;
  attempt: number;
  runUrl: string;
  subject: string;
  status: string;
  finishedAt: string;
  sessions: string[];
};

export const retroPrompt = (
  runs: { dir: string; manifest: AgentRunManifest }[],
  custom?: string,
): string => {
  const listing = runs
    .map(
      ({ dir, manifest: m }) =>
        `- ${m.workflow} / ${m.job}, ${m.subject}: ${m.status}, ${m.finishedAt}. ${m.runUrl} → ${dir}`,
    )
    .join("\n");
  const layout = `Each directory holds a manifest.json and sessions/<project>/<session-id>.jsonl: the Claude Code transcripts of that CI job, with subagents' under sessions/<project>/<session-id>/subagents/. Paths in them start /home/runner/work/open-caddie/open-caddie, which is this checkout.`;
  const opening =
    custom ??
    `/mattpocock-skills:retro Retro these ${runs.length} Agent Runs from the CI software factory, not this session. Look across the batch: rank each finding by how many runs show it, and treat a quirk of one run as noise unless it is severe.`;
  return `${opening}\n\n${layout}\n\nAgent Runs:\n${listing}`;
};
