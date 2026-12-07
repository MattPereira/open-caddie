#!/usr/bin/env node
// Prioritize's board I/O, so the agent spends its tokens on judgement only.
// Runs on Node's type stripping: no imports of other .ts files, no enums.
//   node .agents/skills/prioritize/board.ts read [--pretty]
//   node .agents/skills/prioritize/board.ts bodies <n>...
//   node .agents/skills/prioritize/board.ts set [<n>=<priority>,<size>]...
// set then moves the cards into queue order; with no pairs it only reorders.
import { execFile } from "node:child_process";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

type Login = { login: string };
type Comment = { author: Login | null; body: string; createdAt: string };
type Nodes = { nodes?: { number: number; state: string }[] } | null;

export type RawItem = {
  id: string;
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
  blockedBy?: Nodes;
  blocking?: Nodes;
  comments: Comment[];
};

export type RawMerged = {
  number: number;
  title: string;
  closingIssuesReferences: { number: number }[];
};

export type RawRead = {
  items: RawItem[];
  issues: RawIssue[];
  merged: RawMerged[];
  needsInfoLabelledAt: Record<number, string>;
};

export type Card = {
  n: number;
  title: string;
  status: string;
  lane: string | null;
  priority: string | null;
  size: string | null;
  labels: string[];
  ageDays: number;
  blockedBy: number[];
  closedBlockers: number[];
  blocking: number[];
  excerpt: string;
  lastComment?: string;
  mergedBy?: number;
  checklist?: { total: number; open: number };
  answered?: boolean;
};

export type Field = {
  id: string;
  name: string;
  options?: { id: string; name: string }[];
};

export type Edit = {
  n: number;
  itemId: string;
  fieldId: string;
  optionId: string;
  value: string;
};

const PRIORITIES = ["P0", "P1", "P2"];
const SIZES = ["XS", "S", "M", "L", "XL"];
const EDITABLE = ["Priority", "Size"];
const EXCERPT_CHARS = 600;
const COMMENT_CHARS = 400;
const BOTS = new Set(["vercel", "github-actions"]);
const DAY_MS = 24 * 60 * 60 * 1000;
const RECENT_MERGE_DAYS = 14;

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

function numbers(nodes: Nodes | undefined, state: "OPEN" | "CLOSED") {
  return (nodes?.nodes ?? [])
    .filter((n) => n.state === state)
    .map((n) => n.number);
}

// A tracking issue lists its sub-issues as `- [ ] #n` checklist lines.
function checklist(body: string, open: Set<number>) {
  const refs = [...body.matchAll(/^\s*[-*] \[[ xX]\] #(\d+)/gm)].map((m) =>
    Number(m[1]),
  );
  if (refs.length < 2) return undefined;
  return { total: refs.length, open: refs.filter((r) => open.has(r)).length };
}

function rankOrLast(options: string[], value: string | null) {
  return value === null ? options.length : options.indexOf(value);
}

function byQueueOrder(a: Card, b: Card) {
  return (
    rankOrLast(PRIORITIES, a.priority) - rankOrLast(PRIORITIES, b.priority) ||
    rankOrLast(SIZES, a.size) - rankOrLast(SIZES, b.size) ||
    b.ageDays - a.ageDays
  );
}

export function buildRead(raw: RawRead, now: Date) {
  const issues = new Map(raw.issues.map((i) => [i.number, i]));
  const open = new Set(issues.keys());
  const mergedBy = new Map<number, number>();
  for (const pr of raw.merged)
    for (const ref of pr.closingIssuesReferences)
      mergedBy.set(ref.number, pr.number);

  const cards: Card[] = [];
  for (const item of raw.items) {
    const n = item.content.number;
    const issue = n === undefined ? undefined : issues.get(n);
    if (item.content.type !== "Issue" || item.status === "Done" || !issue)
      continue;
    const labels = issue.labels.map((l) => l.name);
    const comments = humanComments(issue.comments);
    const last = comments.at(-1);
    const since = raw.needsInfoLabelledAt[issue.number];
    const tracking = checklist(issue.body, open);
    const pr = mergedBy.get(issue.number);
    cards.push({
      n: issue.number,
      title: issue.title,
      status: item.status ?? "Triage",
      lane: item.lane ?? null,
      priority: item.priority ?? null,
      size: item.size ?? null,
      labels,
      ageDays: Math.floor(
        (now.getTime() - new Date(issue.createdAt).getTime()) / DAY_MS,
      ),
      blockedBy: numbers(issue.blockedBy, "OPEN"),
      closedBlockers: numbers(issue.blockedBy, "CLOSED"),
      blocking: numbers(issue.blocking, "OPEN"),
      excerpt: clip(issue.body, EXCERPT_CHARS),
      ...(last && { lastComment: clip(last.body, COMMENT_CHARS) }),
      ...(pr !== undefined && { mergedBy: pr }),
      ...(tracking && { checklist: tracking }),
      ...(labels.includes("needs-info") && {
        answered: comments.some((c) => since && c.createdAt > since),
      }),
    });
  }

  return {
    cards: cards.sort(byQueueOrder),
    recentMerges: raw.merged.map((pr) => ({
      n: pr.number,
      title: pr.title,
      closes: pr.closingIssuesReferences.map((r) => r.number),
    })),
  };
}

export function parseAssignments(args: string[]) {
  return args.map((arg) => {
    const match = arg.match(/^#?(\d+)=([\w,]+)$/);
    if (!match)
      throw new Error(`Expected <issue>=<value>[,<value>], got "${arg}".`);
    return {
      n: Number(match[1]),
      values: (match[2] ?? "").split(",").map((v) => v.toUpperCase()),
    };
  });
}

export function resolveEdits(
  assignments: { n: number; values: string[] }[],
  fields: Field[],
  items: RawItem[],
): Edit[] {
  const editable = fields.filter((f) => EDITABLE.includes(f.name));
  return assignments.flatMap(({ n, values }) => {
    const item = items.find((i) => i.content.number === n);
    if (!item) throw new Error(`#${n} isn't on the board.`);
    return values.map((value) => {
      for (const field of editable) {
        const option = field.options?.find((o) => o.name === value);
        if (option)
          return { n, itemId: item.id, fieldId: field.id, optionId: option.id, value };
      }
      throw new Error(`"${value}" is no ${EDITABLE.join(" or ")} option.`);
    });
  });
}

// Board positions are global; each column shows its cards in that order. Moving
// every card after the one before it costs one call per card, so skip it when
// the board already matches.
export function positionMoves(items: RawItem[], cards: Card[]) {
  const itemFor = new Map(items.map((i) => [i.content.number, i.id]));
  const wanted = cards.flatMap((c) => itemFor.get(c.n) ?? []);
  const current = items.map((i) => i.id).filter((id) => wanted.includes(id));
  if (current.join() === wanted.join()) return [];
  return wanted.map((itemId, index) => ({
    itemId,
    afterId: wanted[index - 1] ?? null,
  }));
}

const exec = promisify(execFile);

async function run(args: string[]) {
  const { stdout } = await exec("gh", args, { maxBuffer: 64 * 1024 * 1024 });
  return stdout;
}

async function json<T>(args: string[]): Promise<T> {
  return JSON.parse(await run(args)) as T;
}

// The board is user project 5 of the repo's owner (docs/agents/issue-tracker.md).
async function board() {
  const repo = (
    await run(["repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"])
  ).trim();
  const owner = repo.split("/")[0] ?? "";
  return { repo, project: ["5", "--owner", owner] };
}

async function items(project: string[]) {
  const list = await json<{ items: RawItem[] }>([
    "project",
    "item-list",
    ...project,
    "--limit",
    "1000",
    "--format",
    "json",
  ]);
  return list.items;
}

async function labelledAt(repo: string, n: number) {
  const events = await json<{ event: string; label?: { name: string }; created_at: string }[]>(
    ["api", "--paginate", `repos/${repo}/issues/${n}/events`],
  );
  return events
    .filter((e) => e.event === "labeled" && e.label?.name === "needs-info")
    .at(-1)?.created_at;
}

async function read() {
  const { repo, project } = await board();
  const { items: _items, ...output } = await readBoard(repo, project);
  return output;
}

async function readBoard(repo: string, project: string[]) {
  const since = new Date(Date.now() - RECENT_MERGE_DAYS * DAY_MS).toISOString().slice(0, 10);
  const [boardItems, issues, merged] = await Promise.all([
    items(project),
    json<RawIssue[]>([
      "issue",
      "list",
      "--state",
      "open",
      "--limit",
      "500",
      "--json",
      "number,title,body,createdAt,labels,blockedBy,blocking,comments",
    ]),
    json<RawMerged[]>([
      "pr",
      "list",
      "--state",
      "merged",
      "--search",
      `merged:>=${since}`,
      "--limit",
      "100",
      "--json",
      "number,title,closingIssuesReferences",
    ]),
  ]);
  const needsInfo = issues.filter((i) =>
    i.labels.some((l) => l.name === "needs-info"),
  );
  const dates = await Promise.all(
    needsInfo.map(async (i) => [i.number, await labelledAt(repo, i.number)] as const),
  );
  const needsInfoLabelledAt = Object.fromEntries(
    dates.filter((d): d is readonly [number, string] => d[1] !== undefined),
  );
  return {
    items: boardItems,
    ...buildRead({ items: boardItems, issues, merged, needsInfoLabelledAt }, new Date()),
  };
}

async function bodies(numbers: string[]) {
  return Promise.all(
    numbers.map(async (n) => {
      const issue = await json<RawIssue>([
        "issue",
        "view",
        n,
        "--json",
        "number,title,body,comments",
      ]);
      return {
        n: issue.number,
        title: issue.title,
        body: clean(issue.body),
        comments: humanComments(issue.comments).map(
          (c) => `${c.author?.login}: ${clean(c.body)}`,
        ),
      };
    }),
  );
}

async function set(args: string[]) {
  const { repo, project } = await board();
  const [projectIdLine, fieldList, boardItems] = await Promise.all([
    run(["project", "view", ...project, "--format", "json", "-q", ".id"]),
    json<{ fields: Field[] }>(["project", "field-list", ...project, "--format", "json"]),
    items(project),
  ]);
  const projectId = projectIdLine.trim();
  const edits = resolveEdits(parseAssignments(args), fieldList.fields, boardItems);
  for (const edit of edits) {
    await run([
      "project",
      "item-edit",
      "--project-id",
      projectId,
      "--id",
      edit.itemId,
      "--field-id",
      edit.fieldId,
      "--single-select-option-id",
      edit.optionId,
    ]);
  }
  const { items: after, cards } = await readBoard(repo, project);
  const moves = positionMoves(after, cards);
  for (const move of moves) {
    await run([
      "api",
      "graphql",
      "-f",
      `query=mutation($project: ID!, $item: ID!, $after: ID) {
        updateProjectV2ItemPosition(input: {projectId: $project, itemId: $item, afterId: $after}) { clientMutationId }
      }`,
      "-f",
      `project=${projectId}`,
      "-f",
      `item=${move.itemId}`,
      ...(move.afterId ? ["-f", `after=${move.afterId}`] : []),
    ]);
  }
  return {
    set: edits.map(({ n, value }) => ({ n, value })),
    reordered: moves.length > 0,
  };
}

async function main() {
  const [mode, ...rest] = process.argv.slice(2);
  const indent = rest.includes("--pretty") ? 1 : undefined;
  const args = rest.filter((a) => !a.startsWith("--"));
  const output =
    mode === "read"
      ? await read()
      : mode === "bodies"
        ? await bodies(args)
        : mode === "set"
          ? await set(args)
          : undefined;
  if (output === undefined) {
    console.error("Usage: board.ts read [--pretty] | bodies <n>... | set [<n>=<value>[,<value>]]...");
    process.exit(1);
  }
  console.log(JSON.stringify(output, null, indent));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
