import { execFileSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

export interface Commit {
  ref: string;
  sha: string;
}

export interface Deployment {
  id: string;
  state: string;
  url: string;
  createdAt: number;
}

export interface PreviewVercel {
  create(commit: Commit): Promise<Deployment>;
  get(id: string): Promise<Deployment>;
  listFor(commit: Commit): Promise<Deployment[]>;
}

export type Outcome =
  | { ok: true; url: string }
  | { ok: false; reason: string; deploymentUrl?: string };

const POLL_MS = 5_000;
const REPLACEMENT_POLLS = 12;
const MAX_POLLS = 240;

export function findReplacement(
  cancelled: Deployment,
  candidates: Deployment[],
): Deployment | undefined {
  return candidates
    .filter((d) => d.id !== cancelled.id && d.createdAt >= cancelled.createdAt)
    .toSorted((a, b) => b.createdAt - a.createdAt)[0];
}

export async function deployPreview(
  commit: Commit,
  vercel: PreviewVercel,
  wait: (ms: number) => Promise<unknown> = sleep,
): Promise<Outcome> {
  let current: Deployment;
  try {
    current = await vercel.create(commit);
  } catch (error) {
    return { ok: false, reason: messageOf(error) };
  }

  let pollsWhileCancelled = 0;
  for (let poll = 0; poll < MAX_POLLS; poll++) {
    if (current.state === "READY") return { ok: true, url: current.url };
    if (current.state === "ERROR" || current.state === "BLOCKED")
      return {
        ok: false,
        reason: `The build ended as ${current.state}.`,
        deploymentUrl: current.url,
      };

    if (current.state === "CANCELED") {
      const replacement = findReplacement(
        current,
        await vercel.listFor(commit),
      );
      if (replacement) {
        current = replacement;
        pollsWhileCancelled = 0;
        continue;
      }
      pollsWhileCancelled++;
      if (pollsWhileCancelled > REPLACEMENT_POLLS)
        return {
          ok: false,
          reason: "The deployment was cancelled and nothing replaced it.",
          deploymentUrl: current.url,
        };
    }

    await wait(POLL_MS);
    if (current.state !== "CANCELED") current = await vercel.get(current.id);
  }
  return {
    ok: false,
    reason: "The deployment did not finish in 20 minutes.",
    deploymentUrl: current.url,
  };
}

export const COMMENT_MARKER = "<!-- preview-deploy -->";

export function commentBody(
  outcome: Outcome,
  sha: string,
  runUrl: string,
): string {
  const commit = sha.slice(0, 7);
  if (outcome.ok)
    return `${COMMENT_MARKER}\n**Preview** of ${commit}: ${outcome.url}`;
  const links = [
    `[run](${runUrl})`,
    ...(outcome.deploymentUrl
      ? [`[deployment](${outcome.deploymentUrl})`]
      : []),
  ].join(", ");
  return `${COMMENT_MARKER}\n**No preview** of ${commit}: ${outcome.reason} (${links})`;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

interface ApiDeployment {
  id?: string;
  uid?: string;
  readyState?: string;
  state?: string;
  url: string;
  createdAt?: number;
  created?: number;
  meta?: { githubCommitRef?: string };
}

function toDeployment(raw: ApiDeployment): Deployment {
  return {
    id: raw.id ?? raw.uid ?? "",
    state: raw.readyState ?? raw.state ?? "",
    url: `https://${raw.url}`,
    createdAt: raw.createdAt ?? raw.created ?? 0,
  };
}

const GET_ATTEMPTS = 3;

export function restVercel(config: {
  token: string;
  teamId: string;
  projectId: string;
  repoId: number;
}): PreviewVercel {
  async function request<T>(
    path: string,
    params: Record<string, string> = {},
    body?: unknown,
  ): Promise<T> {
    const query = new URLSearchParams({ teamId: config.teamId, ...params });
    const response = await fetch(`https://api.vercel.com${path}?${query}`, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${config.token}`,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30_000),
    });
    const text = await response.text();
    if (!response.ok)
      throw new Error(`Vercel answered ${response.status}: ${errorIn(text)}`);
    return JSON.parse(text) as T;
  }

  async function get<T>(
    path: string,
    params?: Record<string, string>,
  ): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await request<T>(path, params);
      } catch (error) {
        if (attempt === GET_ATTEMPTS) throw error;
        await sleep(POLL_MS);
      }
    }
  }

  return {
    create: async ({ ref, sha }) =>
      toDeployment(
        await request<ApiDeployment>(
          "/v13/deployments",
          { forceNew: "1" },
          {
            name: "open-caddie",
            project: config.projectId,
            gitSource: { type: "github", repoId: config.repoId, ref, sha },
          },
        ),
      ),
    get: async (id) =>
      toDeployment(await get<ApiDeployment>(`/v13/deployments/${id}`)),
    listFor: async ({ ref, sha }) => {
      const { deployments } = await get<{ deployments: ApiDeployment[] }>(
        "/v6/deployments",
        { projectId: config.projectId, sha, limit: "20" },
      );
      return deployments
        .filter((d) => d.meta?.githubCommitRef === ref)
        .map(toDeployment);
    },
  };
}

function errorIn(text: string): string {
  try {
    const { error } = JSON.parse(text) as {
      error?: { code?: string; message?: string };
    };
    return `${error?.message ?? "no message"} (${error?.code ?? "no code"})`;
  } catch {
    return "a body that isn't JSON";
  }
}

function runGh(...args: string[]): string {
  return execFileSync("gh", args, { encoding: "utf8" }).trim();
}

function openPullFor(repo: string, ref: string): string | undefined {
  const owner = repo.split("/")[0];
  const pulls = JSON.parse(
    runGh(
      "api",
      "-X",
      "GET",
      `repos/${repo}/pulls`,
      "-f",
      "state=open",
      "-f",
      `head=${owner}:${ref}`,
    ),
  ) as { number: number }[];
  return pulls[0] && String(pulls[0].number);
}

function upsertComment(repo: string, pull: string, body: string) {
  const existing = runGh(
    "api",
    "--paginate",
    `repos/${repo}/issues/${pull}/comments`,
    "--jq",
    `.[] | select(.user.login == "github-actions[bot]" and (.body | startswith("${COMMENT_MARKER}"))) | .id`,
  ).split("\n")[0];
  if (existing)
    runGh(
      "api",
      "-X",
      "PATCH",
      `repos/${repo}/issues/comments/${existing}`,
      "-f",
      `body=${body}`,
    );
  else
    runGh("api", `repos/${repo}/issues/${pull}/comments`, "-f", `body=${body}`);
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

async function main() {
  const repo = required("GH_REPO");
  const commit = { ref: required("HEAD_REF"), sha: required("HEAD_SHA") };
  const vercel = restVercel({
    token: required("VERCEL_TOKEN"),
    teamId: required("VERCEL_ORG_ID"),
    projectId: required("VERCEL_PROJECT_ID"),
    repoId: Number(required("REPO_ID")),
  });

  const outcome = await deployPreview(commit, vercel).catch(
    (error: unknown): Outcome => ({ ok: false, reason: messageOf(error) }),
  );
  const body = commentBody(outcome, commit.sha, required("RUN_URL"));
  console.log(body);

  const pull = process.env.PULL || openPullFor(repo, commit.ref);
  if (pull) upsertComment(repo, pull, body);
  if (!outcome.ok) process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
