#!/usr/bin/env node
// Downloads and decrypts the CI agent workflows' Remote Agent Runs, writes a
// timeline.txt beside each one's transcripts, and prints where they are.
// Runs on Node's type stripping: no imports of other .ts files, no enums.
//   node .agents/skills/remote-agent-runs/pull.ts [run-id ...] [options]
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const REMOTE_AGENT_RUNS_DIR = ".remote-agent-runs";

// The private key matching .github/actions/upload-remote-agent-run/recipients.txt
export const ageIdentityPath = (
  env: Record<string, string | undefined>,
  home: string,
): string =>
  env.REMOTE_AGENT_RUNS_AGE_KEY ||
  join(home, ".config", "age", "remote-agent-runs.txt");

const USAGE = `Usage: node .agents/skills/remote-agent-runs/pull.ts [run-id ...] [options]

  --last N           the N most recent Remote Agent Runs (default 10; ignored with run ids)
  --since 7d         only runs since then: 12h, 7d, 2w or a date
  --workflow NAME    explore, implement, implement-spec or review (repeatable)`;

export type RemoteAgentRunsOptions = {
  runIds: string[];
  last: number;
  since?: Date;
  workflows: string[];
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

export const parseRemoteAgentRunsArgs = (
  argv: string[],
  now: Date,
): RemoteAgentRunsOptions => {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      last: { type: "string" },
      since: { type: "string" },
      workflow: { type: "string", multiple: true },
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
  };
};

export type RemoteAgentRunArtifact = {
  name: string;
  runId: string;
  workflow: string;
  job: string;
  createdAt: string;
};

// Names come from .github/actions/upload-remote-agent-run: remote-agent-run.<workflow>.<job>.<attempt>
export const parseArtifactName = (
  name: string,
): { workflow: string; job: string } | undefined => {
  const match = /^remote-agent-run\.([^.]+)\.([^.]+)\.\d+$/.exec(name);
  return match ? { workflow: match[1], job: match[2] } : undefined;
};

/** Newest first. Expects artifacts newest first. */
export const selectRunIds = (
  artifacts: RemoteAgentRunArtifact[],
  options: RemoteAgentRunsOptions,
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

/**
 * A run's artifacts still to fetch. Decided per artifact, not per run, so a
 * re-run's new attempt is fetched, and an artifact whose download was cut
 * short is fetched again.
 */
export const artifactsToDownload = (
  names: string[],
  isComplete: (name: string) => boolean,
): string[] =>
  names.filter((name) => parseArtifactName(name) && !isComplete(name));

export type RemoteAgentRunManifest = {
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

export const runSummary = (
  dir: string,
  manifest: RemoteAgentRunManifest,
): string =>
  `${dir}\n  ${manifest.workflow} / ${manifest.job}, ${manifest.subject}: ${manifest.status}, ${manifest.finishedAt}. ${manifest.runUrl}`;

type Block = {
  type: string;
  text?: string;
  name?: string;
  input?: unknown;
  content?: string | Block[];
  is_error?: boolean;
};

const blockText = (content: string | Block[] | undefined): string =>
  typeof content === "string"
    ? content
    : (content ?? [])
        .map((block) =>
          block.type === "text" ? block.text : `[${block.type}]`,
        )
        .join(" ");

const MAX_TEXT = 200;
const truncate = (text: string): string =>
  text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT - 1)}…` : text;

/**
 * One line per event of a Claude Code transcript (.jsonl): prompts, assistant
 * text, tool calls and results. Everything else (system prompts, api-request
 * blobs, attachments) is left out.
 */
export const timeline = (transcript: string): string[] => {
  const lines: string[] = [];
  for (const raw of transcript.split("\n")) {
    if (!raw.trim()) continue;
    const event = JSON.parse(raw) as {
      type: string;
      timestamp?: string;
      message?: { content: string | Block[] };
    };
    if ((event.type !== "user" && event.type !== "assistant") || !event.message)
      continue;
    const time = event.timestamp?.slice(11, 19) ?? "";
    const add = (label: string, text: string) =>
      lines.push(`${time} ${label}: ${truncate(text.replace(/\s+/g, " "))}`);
    const { content } = event.message;
    if (typeof content === "string") {
      add(event.type, content);
      continue;
    }
    for (const block of content) {
      if (block.type === "text") add(event.type, block.text ?? "");
      else if (block.type === "tool_use")
        add(`tool ${block.name}`, JSON.stringify(block.input));
      else if (block.type === "tool_result")
        add(
          block.is_error ? "ERROR result" : "result",
          blockText(block.content),
        );
    }
  }
  return lines;
};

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

const ARTIFACT_JQ =
  '.artifacts[] | select(.expired | not) | select(.name | startswith("remote-agent-run.")) | {name, runId: (.workflow_run.id | tostring), createdAt: .created_at}';

const listArtifacts = (): RemoteAgentRunArtifact[] =>
  gh([
    "api",
    "--paginate",
    "repos/{owner}/{repo}/actions/artifacts?per_page=100",
    "--jq",
    ARTIFACT_JQ,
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

const listRunArtifactNames = (runId: string): string[] =>
  gh([
    "api",
    "--paginate",
    `repos/{owner}/{repo}/actions/runs/${runId}/artifacts?per_page=100`,
    "--jq",
    ".artifacts[] | select(.expired | not) | .name",
  ])
    .split("\n")
    .filter(Boolean);

// Complete once both files are in: gh extracts the zip in no set order.
const isComplete = (dir: string): boolean =>
  existsSync(join(dir, "manifest.json")) &&
  (existsSync(join(dir, "sessions.tar.gz.age")) ||
    existsSync(join(dir, "sessions")));

const pullRun = (runId: string): string[] => {
  const runDir = join(REMOTE_AGENT_RUNS_DIR, runId);
  let names;
  try {
    names = listRunArtifactNames(runId);
  } catch (error) {
    console.error(`Skipping run ${runId}: ${(error as Error).message}`);
    return [];
  }
  for (const name of artifactsToDownload(names, (n) =>
    isComplete(join(runDir, n)),
  )) {
    const dir = join(runDir, name);
    rmSync(dir, { recursive: true, force: true });
    const result = spawnSync(
      "gh",
      ["run", "download", runId, "--name", name, "--dir", dir],
      { stdio: "inherit" },
    );
    if (result.status !== 0) {
      rmSync(dir, { recursive: true, force: true });
      console.error(`Skipping ${name} of run ${runId}: download failed.`);
    }
  }
  if (!existsSync(runDir)) {
    console.error(`Skipping run ${runId}: no Remote Agent Run artifact.`);
    return [];
  }
  return readdirSync(runDir)
    .map((name) => join(runDir, name))
    .filter(isComplete);
};

// Encrypted by .github/actions/upload-remote-agent-run. Extracts to a temp
// directory first, so an interrupted run never leaves a partial sessions/
// that later runs would take as complete.
const decrypt = (dir: string): void => {
  const encrypted = join(dir, "sessions.tar.gz.age");
  if (existsSync(join(dir, "sessions")) || !existsSync(encrypted)) return;
  const identity = ageIdentityPath(process.env, homedir());
  if (!existsSync(identity)) {
    throw new Error(
      `No age key at ${identity} to decrypt ${encrypted}. Set REMOTE_AGENT_RUNS_AGE_KEY, or see .agents/skills/remote-agent-runs/KEY.md.`,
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

const jsonlIn = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter((name) => name.endsWith(".jsonl"))
        .map((name) => join(dir, name))
    : [];

// Rewritten on every pull, so a change to timeline() reaches old runs too.
const writeTimeline = (dir: string): void => {
  const sections: string[] = [];
  const sessions = join(dir, "sessions");
  if (!existsSync(sessions)) return;
  for (const project of readdirSync(sessions)) {
    for (const transcript of jsonlIn(join(sessions, project))) {
      const session = transcript.slice(0, -".jsonl".length);
      sections.push(
        `== session ${session} ==`,
        ...timeline(readFileSync(transcript, "utf8")),
      );
      for (const subagent of jsonlIn(join(session, "subagents"))) {
        const meta = subagent.replace(/\.jsonl$/, ".meta.json");
        const description = existsSync(meta)
          ? (JSON.parse(readFileSync(meta, "utf8")) as { description?: string })
              .description
          : undefined;
        sections.push(
          "",
          `== subagent ${subagent}${description ? `: ${description}` : ""} ==`,
          ...timeline(readFileSync(subagent, "utf8")),
        );
      }
      sections.push("");
    }
  }
  writeFileSync(join(dir, "timeline.txt"), sections.join("\n"));
};

function main() {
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

  const dirs = runIds.flatMap(pullRun);
  try {
    for (const dir of dirs) {
      decrypt(dir);
      writeTimeline(dir);
    }
  } catch (error) {
    console.error((error as Error).message);
    process.exit(1);
  }

  console.log(
    `${dirs.length} Remote Agent Run(s) in ${REMOTE_AGENT_RUNS_DIR}/:`,
  );
  for (const dir of dirs) {
    const manifest = JSON.parse(
      readFileSync(join(dir, "manifest.json"), "utf8"),
    ) as RemoteAgentRunManifest;
    console.log(runSummary(dir, manifest));
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
