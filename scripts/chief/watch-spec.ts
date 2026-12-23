#!/usr/bin/env node
import { execFile } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { parseArgs, promisify } from "node:util";

export interface Pull {
  number: number;
  title: string;
  head: string;
  mergeable: "MERGEABLE" | "CONFLICTING" | "UNKNOWN";
  verdictComment: string | null;
}

export interface Ticket {
  number: number;
  title: string;
  open: boolean;
  body: string;
  labels: string[];
  unmetBlockers: number[];
  openPulls: Pull[];
}

export interface Spec {
  open: boolean;
  tickets: Ticket[];
}

export interface SpecGitHub {
  runningSpecs(): Promise<number[]>;
  readSpec(spec: number): Promise<Spec>;
}

interface Need {
  key: string;
  text: string;
}

interface Wake {
  finished: boolean;
  needs: Need[];
  known: string[];
}

interface Host {
  sleep(): Promise<void>;
  log(line: string): void;
}

const POLL_MS = 60_000;
const GH_TIMEOUT_MS = 30_000;
export const GIVE_UP_AFTER_FAILURES = 15;

const HAND_OVERS = [
  {
    key: "start",
    label: "ready-for-agent",
    line: "Not Remote AFK",
    wording: "can start",
  },
  {
    key: "chain",
    label: "ready-for-human",
    line: "Breaking schema change",
    wording: "needs its expand-contract chain",
  },
];

function reasonAfter(line: string, body: string): string | undefined {
  return body.match(new RegExp(`^\\*\\*${line}:\\*\\*(.*)$`, "m"))?.[1]?.trim();
}

function handedOverNeed(ticket: Ticket): Need | undefined {
  if (!isWaitingToStart(ticket)) return undefined;
  for (const { key, label, line, wording } of HAND_OVERS) {
    const reason = reasonAfter(line, ticket.body);
    if (reason !== undefined && ticket.labels.includes(label))
      return {
        key: `${key}:${ticket.number}`,
        text: `#${ticket.number} ${wording}: ${ticket.title} (${line}: ${reason})`,
      };
  }
  return undefined;
}

function isWaitingToStart(ticket: Ticket): boolean {
  return (
    ticket.open &&
    !ticket.labels.includes("local-afk") &&
    !ticket.labels.includes("agent:blocked") &&
    !ticket.labels.includes("agent:in-progress") &&
    ticket.unmetBlockers.length === 0 &&
    ticket.openPulls.length === 0
  );
}

function conflictKey(pull: Pull): string {
  return `conflict:${pull.number}@${pull.head}`;
}

function reviewKey(pull: Pull, verdictComment: string): string {
  return `review:${pull.number}@${verdictComment}`;
}

function needsOf(spec: Spec): Need[] {
  const needs = new Map<string, string>();
  for (const ticket of spec.tickets) {
    const { number, title } = ticket;
    const handedOver = handedOverNeed(ticket);
    if (handedOver) needs.set(handedOver.key, handedOver.text);
    if (ticket.open && ticket.labels.includes("agent:blocked"))
      needs.set(`blocked:${number}`, `#${number} is agent:blocked: ${title}`);
    for (const pull of ticket.openPulls)
      if (pull.mergeable === "CONFLICTING" && !needs.has(conflictKey(pull)))
        needs.set(
          conflictKey(pull),
          `PR #${pull.number} for #${number} conflicts with main: ${pull.title}`,
        );
    for (const pull of ticket.openPulls)
      if (
        pull.verdictComment !== null &&
        !needs.has(reviewKey(pull, pull.verdictComment))
      )
        needs.set(
          reviewKey(pull, pull.verdictComment),
          `PR #${pull.number} for #${number} has a review verdict: ${pull.title}`,
        );
  }
  return [...needs].map(([key, text]) => ({ key, text }));
}

function stillKnown(known: string[], spec: Spec, needs: Need[]): string[] {
  const undecided = spec.tickets
    .flatMap((ticket) => ticket.openPulls)
    .filter((pull) => pull.mergeable === "UNKNOWN")
    .map(conflictKey);
  const holding = new Set([...needs.map((need) => need.key), ...undecided]);
  return known.filter((key) => holding.has(key));
}

function checkCommand(spec?: number, known: string[] = []): string {
  return [
    "node scripts/chief/watch-spec.ts",
    ...(spec === undefined ? [] : [spec]),
    ...(known.length === 0 ? [] : ["--known", known.join(",")]),
  ].join(" ");
}

async function retrying<T>(
  call: () => Promise<T>,
  host: Host,
  restart: () => string,
): Promise<T> {
  for (let failures = 1; ; failures++) {
    try {
      return await call();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (failures >= GIVE_UP_AFTER_FAILURES)
        throw new Error(
          `The spec check stopped: GitHub failed ${failures} times in a row.\n${message}\nOnce GitHub answers again, restart it in the background with:\n${restart()}`,
          { cause: error },
        );
      host.log(`GitHub call failed (${failures}), retrying: ${message}`);
      await host.sleep();
    }
  }
}

export async function findRunningSpec(
  gh: Pick<SpecGitHub, "runningSpecs">,
  host: Host,
): Promise<number | null> {
  const specs = await retrying(() => gh.runningSpecs(), host, checkCommand);
  if (specs.length > 1)
    throw new Error(
      `More than one spec is running: ${specs.map((n) => `#${n}`).join(", ")}. Pass the number of the one to watch.`,
    );
  return specs[0] ?? null;
}

export async function watchSpec(
  number: number,
  alreadyKnown: string[],
  gh: SpecGitHub,
  host: Host,
): Promise<Wake> {
  let known = alreadyKnown;
  for (;;) {
    const spec = await retrying(
      () => gh.readSpec(number),
      host,
      () => checkCommand(number, known),
    );
    if (!spec.open) return { finished: true, needs: [], known: [] };
    const needs = needsOf(spec);
    known = stillKnown(known, spec, needs);
    const fresh = needs.filter((need) => !known.includes(need.key));
    if (fresh.length > 0)
      return {
        finished: false,
        needs: fresh,
        known: [...known, ...fresh.map((need) => need.key)],
      };
    await host.sleep();
  }
}

const exec = promisify(execFile);

async function gh<T>(...args: string[]): Promise<T> {
  const { stdout } = await exec("gh", args, {
    maxBuffer: 64 * 1024 * 1024,
    timeout: GH_TIMEOUT_MS,
  });
  return JSON.parse(stdout) as T;
}

type State = "OPEN" | "CLOSED" | "MERGED";

interface TicketNode {
  number: number;
  title: string;
  state: State;
  body: string;
  labels: { nodes: { name: string }[] };
  blockedBy: {
    nodes: { number: number; state: State; stateReason: string | null }[];
  };
  closedByPullRequestsReferences: {
    nodes: {
      number: number;
      title: string;
      state: State;
      mergeable: Pull["mergeable"];
      headRefOid: string;
    }[];
  };
}

interface SpecNode {
  state: State;
  subIssues: {
    nodes: (TicketNode & { subIssues: { nodes: TicketNode[] } })[];
  };
}

function toTicket(node: TicketNode): Ticket {
  return {
    number: node.number,
    title: node.title,
    open: node.state === "OPEN",
    body: node.body,
    labels: node.labels.nodes.map((label) => label.name),
    unmetBlockers: node.blockedBy.nodes
      .filter((blocker) => !isMet(blocker))
      .map((blocker) => blocker.number),
    openPulls: node.closedByPullRequestsReferences.nodes
      .filter((pull) => pull.state === "OPEN")
      .map((pull) => ({
        number: pull.number,
        title: pull.title,
        head: pull.headRefOid.slice(0, 7),
        mergeable: pull.mergeable,
        verdictComment: null,
      })),
  };
}

export function ticketsAndChainSteps(spec: SpecNode): Ticket[] {
  return spec.subIssues.nodes.flatMap((ticket) =>
    [ticket, ...ticket.subIssues.nodes].map(toTicket),
  );
}

export function isMet(blocker: {
  state: string;
  stateReason: string | null;
}): boolean {
  return blocker.state === "CLOSED" && blocker.stateReason === "COMPLETED";
}

const AGENT_REVIEW_VERDICT_LINE = /^## Standards:/m;

export interface Comment {
  id: string;
  body: string;
}

export interface CommentPage {
  comments: Comment[];
  earlier: string | null;
}

export async function latestVerdict(
  readPage: (before: string | null) => Promise<CommentPage>,
): Promise<string | null> {
  for (let before: string | null = null; ;) {
    const { comments, earlier } = await readPage(before);
    const verdict = comments.findLast(({ body }) =>
      AGENT_REVIEW_VERDICT_LINE.test(body),
    );
    if (verdict) return verdict.id;
    if (earlier === null) return null;
    before = earlier;
  }
}

export async function withVerdicts(
  tickets: Ticket[],
  readVerdict: (pull: number) => Promise<string | null>,
): Promise<Ticket[]> {
  const pulls = new Set(
    tickets.flatMap((ticket) => ticket.openPulls.map((pull) => pull.number)),
  );
  const verdicts = new Map(
    await Promise.all(
      [...pulls].map(async (pull) => [pull, await readVerdict(pull)] as const),
    ),
  );
  return tickets.map((ticket) => ({
    ...ticket,
    openPulls: ticket.openPulls.map((pull) => ({
      ...pull,
      verdictComment: verdicts.get(pull.number) ?? null,
    })),
  }));
}

const COMMENTS_QUERY = `
  query ($owner: String!, $name: String!, $pull: Int!, $before: String) {
    repository(owner: $owner, name: $name) {
      pullRequest(number: $pull) {
        comments(last: 100, before: $before) {
          nodes { url body }
          pageInfo { hasPreviousPage startCursor }
        }
      }
    }
  }
`;

interface CommentsNode {
  nodes: { url: string; body: string }[];
  pageInfo: { hasPreviousPage: boolean; startCursor: string | null };
}

export function toCommentPage({ nodes, pageInfo }: CommentsNode): CommentPage {
  return {
    comments: nodes.map(({ url, body }) => ({
      id: url.slice(url.lastIndexOf("-") + 1),
      body,
    })),
    earlier: pageInfo.hasPreviousPage ? pageInfo.startCursor : null,
  };
}

async function readCommentPage(
  pull: number,
  before: string | null,
): Promise<CommentPage> {
  const { data } = await gh<{
    data: { repository: { pullRequest: { comments: CommentsNode } } };
  }>(
    "api",
    "graphql",
    "-F",
    "owner={owner}",
    "-F",
    "name={repo}",
    "-F",
    `pull=${pull}`,
    ...(before === null ? [] : ["-f", `before=${before}`]),
    "-f",
    `query=${COMMENTS_QUERY}`,
  );
  return toCommentPage(data.repository.pullRequest.comments);
}

const SPEC_QUERY = `
  fragment ticket on Issue {
    number
    title
    state
    body
    labels(first: 50) { nodes { name } }
    blockedBy(first: 50) { nodes { number state stateReason } }
    closedByPullRequestsReferences(first: 20) {
      nodes { number title state mergeable headRefOid }
    }
  }
  query ($owner: String!, $name: String!, $spec: Int!) {
    repository(owner: $owner, name: $name) {
      issue(number: $spec) {
        state
        subIssues(first: 50) {
          nodes {
            ...ticket
            subIssues(first: 20) { nodes { ...ticket } }
          }
        }
      }
    }
  }
`;

const cliGitHub: SpecGitHub = {
  runningSpecs: async () => {
    const specs = await gh<{ number: number }[]>(
      "issue",
      "list",
      "--state",
      "open",
      "--label",
      "agent:implement-spec",
      "--json",
      "number",
    );
    return specs.map((spec) => spec.number);
  },
  readSpec: async (spec) => {
    const { data } = await gh<{
      data: { repository: { issue: SpecNode } };
    }>(
      "api",
      "graphql",
      "-F",
      "owner={owner}",
      "-F",
      "name={repo}",
      "-F",
      `spec=${spec}`,
      "-f",
      `query=${SPEC_QUERY}`,
    );
    const { issue } = data.repository;
    return {
      open: issue.state === "OPEN",
      tickets: await withVerdicts(ticketsAndChainSteps(issue), (pull) =>
        latestVerdict((before) => readCommentPage(pull, before)),
      ),
    };
  },
};

function readArgs() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { known: { type: "string", default: "" } },
  });
  const [spec, ...extra] = positionals;
  if (extra.length > 0 || (spec !== undefined && !/^\d+$/.test(spec)))
    throw new Error(
      `Usage: ${checkCommand()} [<spec number>] [--known <keys>]`,
    );
  return {
    spec: spec === undefined ? undefined : Number(spec),
    known: values.known.split(",").filter(Boolean),
  };
}

async function main() {
  const args = readArgs();
  const host: Host = {
    sleep: () => delay(POLL_MS),
    log: (line) => console.error(line),
  };
  const spec = args.spec ?? (await findRunningSpec(cliGitHub, host));
  if (spec === null) {
    console.log("No spec is running: no open issue has agent:implement-spec.");
    return;
  }
  const wake = await watchSpec(spec, args.known, cliGitHub, host);
  if (wake.finished) {
    console.log(`Spec #${spec} is closed. Nothing left to watch.`);
    return;
  }
  console.log(
    [
      `Spec #${spec} needs you:`,
      ...wake.needs.map((need) => `- ${need.text}`),
      "",
      "Restart the check in the background now, before acting on these:",
      checkCommand(spec, wake.known),
    ].join("\n"),
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href)
  await main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
