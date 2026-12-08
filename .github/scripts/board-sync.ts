// See .github/workflows/board-sync.yml and docs/adr/0010-board-is-a-projection-of-labels.md.
import { fileURLToPath } from "node:url";
import {
  type BoardGitHub,
  type Card,
  cliBoardGitHub,
  type Issue,
  type Lane,
  type Status,
} from "./board-sync-github.ts";

export type SyncTarget = { issues: number[] } | { pull: number } | "all";

// The last rule that matches wins. This order is precedence, not the board's
// column order: Blocked sits left of the Ready columns on the board but must
// beat them here.
const STATUS_RULES: [Status, (issue: Issue) => boolean][] = [
  ["Ready for Agent", labelled("ready-for-agent")],
  ["Ready for Human", labelled("ready-for-human")],
  [
    "Blocked",
    (issue) =>
      labelled("wait:dependency")(issue) ||
      (labelled("ready-for-agent", "ready-for-human")(issue) &&
        issue.openBlockers > 0),
  ],
  [
    "In progress",
    (issue) =>
      labelled(
        "agent:queued",
        "agent:implement",
        "agent:explore",
        "agent:implement-spec",
        "agent:in-progress",
        "local-worker",
        "human:in-progress",
      )(issue) || issue.openSubIssues.length > 0,
  ],
  ["Needs Human", labelled("agent:blocked", "needs-a-human")],
  ["In review", (issue) => issue.openClosingPulls > 0],
  ["Done", (issue) => !issue.open],
];

const LANE_RULES: [Lane, (issue: Issue) => boolean][] = [
  ["Local", labelled("local-worker")],
  ["Human", labelled("ready-for-human", "needs-a-human", "human:in-progress")],
  [
    "Factory",
    (issue) =>
      labelled("ready-for-agent")(issue) ||
      issue.labels.some((label) => label.startsWith("agent:")) ||
      // The factory starts each expand/contract step, so it works the parent.
      issue.openSubIssues.some((labels) => labels.includes("expand-contract")),
  ],
];

function labelled(...names: string[]) {
  return (issue: Issue) => issue.labels.some((label) => names.includes(label));
}

function cardFor(issue: Issue): Card {
  const status =
    STATUS_RULES.findLast(([, matches]) => matches(issue))?.[0] ?? "Triage";
  const lane = LANE_RULES.find(([, matches]) => matches(issue))?.[0] ?? null;
  return { status, lane };
}

async function issuesFor(target: SyncTarget, gh: BoardGitHub) {
  if (target === "all") return gh.openIssues();
  if ("pull" in target) return gh.issuesClosedBy(target.pull);
  return target.issues;
}

export async function syncBoard(
  target: SyncTarget,
  gh: BoardGitHub,
  log: (line: string) => void = console.log,
): Promise<void> {
  const failed: number[] = [];
  const queue = await issuesFor(target, gh);
  // A parent's card follows its sub-issues, and a blocked issue's follows its
  // blockers, and no event fires on either when those change.
  const queued = new Set(queue);
  const enqueue = (number: number) => {
    if (queued.has(number)) return;
    queued.add(number);
    queue.push(number);
  };
  // One bad issue mustn't stop a resync of the rest.
  for (const number of queue) {
    try {
      const issue = await gh.readIssue(number);
      const card = cardFor(issue);
      await gh.setCard(number, card);
      log(`#${number}: ${card.status}, lane ${card.lane ?? "(none)"}`);
      if (issue.parent !== null) enqueue(issue.parent);
      issue.blocking.forEach(enqueue);
    } catch (error) {
      failed.push(number);
      log(`::error::#${number} not synced: ${error}`);
    }
  }
  if (failed.length > 0)
    throw new Error(`Not synced: ${failed.map((n) => `#${n}`).join(", ")}.`);
}

function required(value: string | undefined, name: string): string {
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

// A dispatch's `issue` is free text; a typo must fail, not sync nothing.
function number(value: string, name: string): number {
  if (!/^\d+$/.test(value))
    throw new Error(`${name} must be a number, got "${value}".`);
  return Number(value);
}

export function targetFrom(env: NodeJS.ProcessEnv): SyncTarget {
  if (env.ISSUE) return { issues: [number(env.ISSUE, "ISSUE")] };
  if (env.PULL) return { pull: number(env.PULL, "PULL") };
  return "all";
}

async function main() {
  const env = process.env;
  const gh = cliBoardGitHub(
    required(env.GH_REPO, "GH_REPO"),
    {
      owner: required(env.BOARD_OWNER, "BOARD_OWNER"),
      number: Number(required(env.BOARD_NUMBER, "BOARD_NUMBER")),
    },
    {
      repoToken: required(env.GH_TOKEN, "GH_TOKEN"),
      boardToken: required(env.BOARD_TOKEN, "BOARD_TOKEN"),
    },
  );
  await syncBoard(targetFrom(env), gh);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
