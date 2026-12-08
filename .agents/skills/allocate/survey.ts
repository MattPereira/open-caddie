#!/usr/bin/env node
// Allocate's survey: fetches the board, GitHub, git and Orca in parallel and
// prints the derived picture as JSON, so the agent spends its tokens on
// judgement only.
// Runs on Node's type stripping: no imports of other .ts files, no enums.
//   node .agents/skills/allocate/survey.ts [--pretty]
//   node .agents/skills/allocate/survey.ts bodies <n>...
import { execFile } from "node:child_process";
import { basename } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

type Login = { login: string };
type Comment = { author: Login | null; body: string };

// A card on the board (user project 5), as `gh project item-list` prints it.
export type RawItem = {
  content: { number?: number; type: string };
  status?: string;
  lane?: string;
  priority?: string;
  size?: string;
};

export type RawIssue = {
  number: number;
  title: string;
  body: string;
  createdAt: string;
  labels: { name: string }[];
  comments: Comment[];
};

export type RawPr = {
  number: number;
  title: string;
  body: string;
  author: Login;
  headRefName: string;
  isDraft: boolean;
  reviewDecision: string;
  statusCheckRollup: { conclusion?: string; state?: string; status?: string }[];
  closingIssuesReferences: { number: number }[];
  comments: Comment[];
};

export type RawWorktree = {
  path: string;
  branch: string | null;
  isMain: boolean;
  status: GitStatus | null;
  orca: { comment: string; live: boolean; agents: string[] } | null;
};

export type GitStatus = {
  upstream: string | null;
  ahead: number;
  behind: number;
  dirty: number;
};

export type Raw = {
  repo: string;
  me: string;
  items: RawItem[];
  issues: RawIssue[];
  prs: RawPr[];
  worktrees: RawWorktree[];
  warnings: string[];
};

type Detail = { excerpt: string; lastComment?: string };

export type Lane = "Human" | "Local" | "Factory";

export type Interrupt = {
  n: number | null;
  title: string;
  action: string;
  why: string;
  path?: string;
  detail?: Detail;
};

export type Pick = {
  n: number;
  title: string;
  action: string;
  why: string;
  priority: string | null;
  size: string | null;
  ageDays: number;
  detail?: Detail;
};

export type Picture = {
  repo: string;
  me: string;
  capacity: Record<Lane, { limit: number; used: number; free: number }>;
  interrupts: Interrupt[];
  plan: Record<Lane, Pick[]>;
  waiting: (Pick & { lane: Lane })[];
  running: { lane: Lane; n: number; title: string }[];
  worktrees: (Omit<RawWorktree, "isMain" | "orca"> & {
    pr: number | null;
    agents: string[];
    why: string;
  })[];
  drift: { triage: number[]; unranked: number[] };
  warnings: string[];
};

export const CAPACITY: Record<Lane, number> = { Human: 2, Local: 3, Factory: 5 };
const PRIORITIES = ["P0", "P1", "P2"];
const SIZES = ["XS", "S", "M", "L", "XL"];
const DETAIL_LIMIT = 5;
const EXCERPT_CHARS = 600;
const COMMENT_CHARS = 400;
const DAY_MS = 24 * 60 * 60 * 1000;
const BOTS = new Set(["vercel", "github-actions"]);
// What the implement prompts in .sandcastle/agent-workflows forbid the factory
// to edit. survey.test.ts fails when this drifts from them.
export const FACTORY_FORBIDDEN = [
  ".github/",
  ".husky/",
  "lint-staged.config.mjs",
  "core.hooksPath",
];
const RED = new Set([
  "FAILURE",
  "ERROR",
  "TIMED_OUT",
  "CANCELLED",
  "ACTION_REQUIRED",
  "STARTUP_FAILURE",
]);
const DONE_CONCLUSIONS = new Set(["SUCCESS", "NEUTRAL", "SKIPPED"]);

export function checksState(rollup: RawPr["statusCheckRollup"]) {
  let pending = false;
  for (const check of rollup) {
    const result = check.conclusion || check.state || "";
    if (RED.has(result)) return "red";
    if (!DONE_CONCLUSIONS.has(result)) pending = true;
  }
  return pending ? "pending" : "green";
}

export function prAction(pr: RawPr, me: string) {
  const checks = checksState(pr.statusCheckRollup);
  const byAgent = pr.headRefName.startsWith("agent/");
  const who = byAgent ? "agent PR" : pr.author.login === me ? "your PR" : "PR";
  const state = pr.isDraft ? "draft" : `checks ${checks}`;
  const why = `${who}, ${state}`;
  if (checks === "red") return { action: "fix" as const, why };
  if (pr.reviewDecision === "CHANGES_REQUESTED")
    return { action: "fix" as const, why: `${who}, changes requested` };
  if (pr.reviewDecision === "APPROVED" || (!byAgent && pr.author.login === me))
    return { action: "merge" as const, why };
  return { action: "review" as const, why };
}

export function parseWorktrees(porcelain: string) {
  return porcelain
    .trim()
    .split(/\n\s*\n/)
    .map((block, index) => {
      const lines = block.split("\n");
      const path = lines.find((l) => l.startsWith("worktree "))?.slice(9) ?? "";
      const ref = lines.find((l) => l.startsWith("branch "))?.slice(7);
      return {
        path,
        branch: ref ? ref.replace("refs/heads/", "") : null,
        isMain: index === 0,
      };
    })
    .filter((w) => w.path);
}

export function parseStatus(output: string): GitStatus {
  const [head = "", ...files] = output.split("\n").filter(Boolean);
  const upstream = head.match(/\.\.\.(\S+)/)?.[1] ?? null;
  return {
    upstream,
    ahead: Number(head.match(/ahead (\d+)/)?.[1] ?? 0),
    behind: Number(head.match(/behind (\d+)/)?.[1] ?? 0),
    dirty: files.length,
  };
}

function clean(text: string) {
  return text
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function clip(text: string, chars: number) {
  const cleaned = clean(text);
  return cleaned.length > chars ? `${cleaned.slice(0, chars)}…` : cleaned;
}

function humanComments(comments: Comment[]) {
  return comments.filter(
    (c) =>
      c.author &&
      !BOTS.has(c.author.login) &&
      !c.author.login.endsWith("[bot]"),
  );
}

function detail(body: string, comments: Comment[]): Detail {
  const last = humanComments(comments).at(-1);
  return {
    excerpt: clip(body, EXCERPT_CHARS),
    ...(last && { lastComment: clip(last.body, COMMENT_CHARS) }),
  };
}

// Worktrees and branches for an issue are named `<n>-<slug>`.
function issueOf(w: { path: string; branch: string | null }) {
  const match =
    basename(w.path).match(/^(\d+)-/) ?? w.branch?.match(/^(\d+)-/);
  return match ? Number(match[1]) : null;
}

function worktreeFor(issue: number, worktrees: RawWorktree[]) {
  return worktrees.find(
    (w) =>
      !w.isMain &&
      (issueOf(w) === issue ||
        new RegExp(`#${issue}\\b`).test(w.orca?.comment ?? "")),
  );
}

function rankOrLast(options: string[], value: string | null) {
  return value === null ? options.length : options.indexOf(value);
}

function byQueueOrder(a: Pick, b: Pick) {
  return (
    rankOrLast(PRIORITIES, a.priority) - rankOrLast(PRIORITIES, b.priority) ||
    rankOrLast(SIZES, a.size) - rankOrLast(SIZES, b.size) ||
    b.ageDays - a.ageDays
  );
}

const INTERRUPT_ORDER = [
  "fix",
  "merge",
  "review",
  "worktree",
  "workerGone",
  "needsHuman",
] as const;
type InterruptKind = (typeof INTERRUPT_ORDER)[number];

// A card holds a Factory slot while its billed run is starting or running. A
// spec chain builds one ticket at a time, so its queued tickets and its parent
// hold none; the parent holds one only while the spec is being split, before
// any ticket carries its `spec:<n>` label.
function factoryRun(
  n: number,
  status: string,
  has: (label: string) => boolean,
  specsWithTickets: Set<number>,
) {
  return (
    has("agent:implement") ||
    has("agent:explore") ||
    has("agent:in-progress") ||
    (has("agent:implement-spec") &&
      status === "In progress" &&
      !specsWithTickets.has(n))
  );
}

export function buildPicture(raw: Raw, now: Date): Picture {
  const { me, prs, worktrees } = raw;
  const issues = new Map(raw.issues.map((i) => [i.number, i]));
  const specsWithTickets = new Set(
    raw.issues.flatMap((i) =>
      i.labels.flatMap((l) => {
        const spec = /^spec:(\d+)$/.exec(l.name)?.[1];
        return spec ? [Number(spec)] : [];
      }),
    ),
  );
  const prForIssue = new Map<number, number>();
  for (const pr of prs)
    for (const ref of pr.closingIssuesReferences)
      prForIssue.set(ref.number, pr.number);
  const details = new Map<number, Detail>();
  for (const pr of prs) details.set(pr.number, detail(pr.body, pr.comments));

  const interrupts: (Interrupt & { kind: InterruptKind })[] = prs.map(
    (pr) => {
      const { action, why } = prAction(pr, me);
      return { n: pr.number, title: pr.title, action, why, kind: action };
    },
  );
  const used: Record<Lane, number> = { Human: 0, Local: 0, Factory: 0 };
  const running: Picture["running"] = [];
  const humanReady: Pick[] = [];
  const agentReady: (Pick & { forbidden: string[] })[] = [];
  const drift: Picture["drift"] = { triage: [], unranked: [] };

  for (const item of raw.items) {
    const issue = issues.get(item.content.number ?? 0);
    if (item.content.type !== "Issue" || !issue) continue;
    const { number: n, title } = issue;
    const labels = issue.labels.map((l) => l.name);
    const has = (label: string) => labels.includes(label);
    const status = item.status ?? "Triage";
    details.set(n, detail(issue.body, issue.comments));

    if (status === "Triage") drift.triage.push(n);
    const ready = status === "Ready for Agent" || status === "Ready for Human";
    if ((ready || status === "Blocked") && !item.priority)
      drift.unranked.push(n);

    if (has("local-worker")) {
      // A worker stays live after opening its PR, to watch CI.
      if (worktreeFor(n, worktrees)?.orca?.live) {
        used.Local++;
        running.push({ lane: "Local", n, title });
        continue;
      }
      if (!prForIssue.has(n)) {
        interrupts.push({
          n,
          title,
          action: "resume",
          why: "local worker gone",
          kind: "workerGone",
        });
        continue;
      }
    }
    if (status === "In progress" && has("human:in-progress")) {
      used.Human++;
      running.push({ lane: "Human", n, title });
      continue;
    }
    if (factoryRun(n, status, has, specsWithTickets)) {
      used.Factory++;
      running.push({ lane: "Factory", n, title });
      continue;
    }
    if (status === "Needs Human") {
      interrupts.push({
        n,
        title,
        action: "unblock",
        why: has("agent:blocked") ? "agent:blocked" : "needs-a-human",
        kind: "needsHuman",
      });
      continue;
    }
    if (!ready) continue;

    const pick: Pick = {
      n,
      title,
      action: "start",
      why: "",
      priority: item.priority ?? null,
      size: item.size ?? null,
      ageDays: Math.floor((now.getTime() - Date.parse(issue.createdAt)) / DAY_MS),
    };
    if (!pick.priority) pick.why = "unranked, run /prioritize";
    if (status === "Ready for Human") humanReady.push(pick);
    else
      agentReady.push({
        ...pick,
        forbidden: FACTORY_FORBIDDEN.filter((p) => issue.body.includes(p)),
      });
  }

  const branchPr = new Map(prs.map((pr) => [pr.headRefName, pr.number]));
  const pictureWorktrees = worktrees
    .filter((w) => !w.isMain)
    .map(({ isMain: _main, orca, ...w }) => {
      const pr = (w.branch && branchPr.get(w.branch)) || null;
      const unsaved = [
        w.status?.dirty && `${w.status.dirty} dirty files`,
        w.status?.ahead && `${w.status.ahead} unpushed`,
        w.status && !w.status.upstream && "no upstream",
      ].filter((r): r is string => Boolean(r));
      const reasons = [!pr && "no PR", ...unsaved, orca?.live && "agent live"];
      if (!orca?.live && unsaved.length > 0)
        interrupts.push({
          n: issueOf(w),
          title: w.branch ?? basename(w.path),
          action: "resume",
          why: unsaved.join(", "),
          path: w.path,
          kind: "worktree",
        });
      return {
        ...w,
        pr,
        agents: orca?.agents ?? [],
        why: reasons.filter(Boolean).join(", "),
      };
    });

  const capacity = {} as Picture["capacity"];
  for (const lane of ["Human", "Local", "Factory"] as const) {
    const free = Math.max(0, CAPACITY[lane] - used[lane]);
    capacity[lane] = { limit: CAPACITY[lane], used: used[lane], free };
  }

  const plan: Picture["plan"] = { Human: [], Local: [], Factory: [] };
  const waiting: Picture["waiting"] = [];
  const place = (lane: Lane, pick: Pick) => {
    if (plan[lane].length < capacity[lane].free) plan[lane].push(pick);
    else waiting.push({ ...pick, lane });
  };
  for (const pick of humanReady.sort(byQueueOrder)) place("Human", pick);
  // Agent work goes to the Factory; only a card the factory may not edit
  // takes a Local slot, so the human's machine stays free.
  for (const { forbidden, ...pick } of agentReady.sort(byQueueOrder)) {
    if (forbidden.length > 0)
      place("Local", {
        ...pick,
        action: "build",
        why: `edits ${forbidden.join(", ")}, factory can't`,
      });
    else place("Factory", { ...pick, action: "implement" });
  }

  const withDetail = <T extends { n: number | null }>(list: T[]) =>
    list.map((item, index) =>
      index < DETAIL_LIMIT && item.n !== null
        ? { ...item, detail: details.get(item.n) }
        : item,
    );
  return {
    repo: raw.repo,
    me,
    capacity,
    interrupts: withDetail(
      interrupts
        .sort(
          (a, b) =>
            INTERRUPT_ORDER.indexOf(a.kind) - INTERRUPT_ORDER.indexOf(b.kind),
        )
        .map(({ kind: _kind, ...i }) => i),
    ),
    plan: {
      Human: withDetail(plan.Human),
      Local: withDetail(plan.Local),
      Factory: withDetail(plan.Factory),
    },
    waiting,
    running,
    worktrees: pictureWorktrees,
    drift,
    warnings: raw.warnings,
  };
}

const exec = promisify(execFile);

async function run(cmd: string, args: string[], cwd?: string) {
  const { stdout } = await exec(cmd, args, {
    cwd,
    maxBuffer: 64 * 1024 * 1024,
  });
  return stdout;
}

async function json<T>(cmd: string, args: string[]): Promise<T> {
  return JSON.parse(await run(cmd, args)) as T;
}

export type OrcaWorktree = {
  path: string;
  comment?: string;
  liveTerminalCount: number;
  agents: { agentType: string; state: string; prompt?: string }[];
};

type OrcaPs = { result: { worktrees: OrcaWorktree[] } };

// "done" agents are idle at their prompt, still live; a live worker needs both
// an open terminal and an agent in it.
export function orcaInfo(o: OrcaWorktree): RawWorktree["orca"] {
  return {
    comment: o.comment ?? "",
    live: o.liveTerminalCount > 0 && o.agents.length > 0,
    agents: o.agents.map(
      (a) => `${a.agentType} ${a.state}: ${(a.prompt ?? "").slice(0, 120)}`,
    ),
  };
}

async function orcaWorktrees(warnings: string[]) {
  try {
    const ps = await json<OrcaPs>("orca", [
      "worktree",
      "ps",
      "--json",
      "--limit",
      "500",
    ]);
    return ps.result.worktrees;
  } catch (error) {
    warnings.push(
      `orca worktree ps failed: ${(error as Error).message.split("\n")[0]}`,
    );
    return [];
  }
}

async function gitStatus(path: string) {
  try {
    return parseStatus(await run("git", ["-C", path, "status", "-sb"]));
  } catch {
    return null;
  }
}

async function fetchRaw(): Promise<Raw> {
  const warnings: string[] = [];
  const repo = (
    await run("gh", [
      "repo",
      "view",
      "--json",
      "nameWithOwner",
      "-q",
      ".nameWithOwner",
    ])
  ).trim();
  const owner = repo.split("/")[0] ?? "";
  const [me, board, issues, prs, porcelain, orca] = await Promise.all([
    run("gh", ["api", "user", "-q", ".login"]),
    // The board is user project 5 of the repo's owner (docs/agents/project-board.md).
    json<{ items: RawItem[] }>("gh", [
      "project",
      "item-list",
      "5",
      "--owner",
      owner,
      "--limit",
      "1000",
      "--format",
      "json",
    ]),
    json<RawIssue[]>("gh", [
      "issue",
      "list",
      "--state",
      "open",
      "--limit",
      "500",
      "--json",
      "number,title,body,createdAt,labels,comments",
    ]),
    json<RawPr[]>("gh", [
      "pr",
      "list",
      "--state",
      "open",
      "--json",
      "number,title,body,author,headRefName,isDraft,reviewDecision,statusCheckRollup,closingIssuesReferences,comments",
    ]),
    run("git", ["worktree", "list", "--porcelain"]),
    orcaWorktrees(warnings),
  ]);
  const worktrees = await Promise.all(
    parseWorktrees(porcelain).map(async (w) => {
      const o = orca.find((ow) => ow.path === w.path);
      return {
        ...w,
        status: w.isMain ? null : await gitStatus(w.path),
        orca: o ? orcaInfo(o) : null,
      };
    }),
  );
  return {
    repo,
    me: me.trim(),
    items: board.items,
    issues,
    prs,
    worktrees,
    warnings,
  };
}

async function bodies(numbers: string[]) {
  const fields = "number,title,state,labels,body,comments";
  return Promise.all(
    numbers.map(async (n) => {
      const item = await json<RawIssue & { state: string }>("gh", [
        "issue",
        "view",
        n,
        "--json",
        fields,
      ]).catch(() =>
        json<RawIssue & { state: string }>("gh", [
          "pr",
          "view",
          n,
          "--json",
          fields,
        ]),
      );
      return {
        n: item.number,
        title: item.title,
        state: item.state,
        labels: item.labels.map((l) => l.name),
        body: clean(item.body),
        comments: humanComments(item.comments).map(
          (c) => `${c.author?.login}: ${clean(c.body)}`,
        ),
      };
    }),
  );
}

async function main() {
  const [mode, ...rest] = process.argv.slice(2);
  const indent =
    rest.includes("--pretty") || mode === "--pretty" ? 1 : undefined;
  const output =
    mode === "bodies"
      ? await bodies(rest.filter((a) => !a.startsWith("--")))
      : buildPicture(await fetchRaw(), new Date());
  console.log(JSON.stringify(output, null, indent));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
