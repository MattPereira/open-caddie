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
}

export interface Ticket {
  number: number;
  title: string;
  open: boolean;
  body: string;
  labels: string[];
  openBlockers: number[];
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

interface Clock {
  sleep(): Promise<void>;
  log(line: string): void;
}

const POLL_MS = 60_000;
const GH_TIMEOUT_MS = 30_000;
export const GIVE_UP_AFTER_FAILURES = 15;

const NOT_REMOTE_AFK = /^\*\*(Not Remote AFK:)\*\*(.*)$/m;

function canStart(ticket: Ticket): boolean {
  return (
    NOT_REMOTE_AFK.test(ticket.body) &&
    ticket.labels.includes("ready-for-agent") &&
    !ticket.labels.includes("local-afk") &&
    ticket.openBlockers.length === 0 &&
    ticket.openPulls.length === 0
  );
}

function conflictKey(pull: Pull): string {
  return `conflict:${pull.number}@${pull.head}`;
}

function needsOf(spec: Spec): Need[] {
  const needs = new Map<string, string>();
  for (const ticket of spec.tickets) {
    const { number, title } = ticket;
    if (ticket.open && canStart(ticket)) {
      const [, label, reason] = ticket.body.match(NOT_REMOTE_AFK) ?? [];
      needs.set(
        `start:${number}`,
        `#${number} can start: ${title} (${label}${reason?.trimEnd()})`,
      );
    }
    if (ticket.open && ticket.labels.includes("agent:blocked"))
      needs.set(`blocked:${number}`, `#${number} is agent:blocked: ${title}`);
    for (const pull of ticket.openPulls)
      if (pull.mergeable === "CONFLICTING" && !needs.has(conflictKey(pull)))
        needs.set(
          conflictKey(pull),
          `PR #${pull.number} for #${number} conflicts with main: ${pull.title}`,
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

function command(spec?: number, known: string[] = []): string {
  return [
    "node scripts/chief/watch-spec.ts",
    ...(spec === undefined ? [] : [spec]),
    ...(known.length === 0 ? [] : ["--known", known.join(",")]),
  ].join(" ");
}

async function retrying<T>(
  call: () => Promise<T>,
  clock: Clock,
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
      clock.log(`GitHub call failed (${failures}), retrying: ${message}`);
      await clock.sleep();
    }
  }
}

export async function findRunningSpec(
  gh: SpecGitHub,
  clock: Clock,
): Promise<number | null> {
  const specs = await retrying(() => gh.runningSpecs(), clock, command);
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
  clock: Clock,
): Promise<Wake> {
  let known = alreadyKnown;
  for (;;) {
    const spec = await retrying(
      () => gh.readSpec(number),
      clock,
      () => command(number, known),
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
    await clock.sleep();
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

interface SpecNode {
  state: State;
  subIssues: {
    nodes: {
      number: number;
      title: string;
      state: State;
      body: string;
      labels: { nodes: { name: string }[] };
      blockedBy: { nodes: { number: number; state: State }[] };
      closedByPullRequestsReferences: {
        nodes: {
          number: number;
          title: string;
          state: State;
          mergeable: Pull["mergeable"];
          headRefOid: string;
        }[];
      };
    }[];
  };
}

const SPEC_QUERY = `
  query ($owner: String!, $name: String!, $spec: Int!) {
    repository(owner: $owner, name: $name) {
      issue(number: $spec) {
        state
        subIssues(first: 50) {
          nodes {
            number
            title
            state
            body
            labels(first: 50) { nodes { name } }
            blockedBy(first: 50) { nodes { number state } }
            closedByPullRequestsReferences(first: 20) {
              nodes { number title state mergeable headRefOid }
            }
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
      tickets: issue.subIssues.nodes.map((ticket) => ({
        number: ticket.number,
        title: ticket.title,
        open: ticket.state === "OPEN",
        body: ticket.body,
        labels: ticket.labels.nodes.map((label) => label.name),
        openBlockers: ticket.blockedBy.nodes
          .filter((blocker) => blocker.state === "OPEN")
          .map((blocker) => blocker.number),
        openPulls: ticket.closedByPullRequestsReferences.nodes
          .filter((pull) => pull.state === "OPEN")
          .map((pull) => ({
            number: pull.number,
            title: pull.title,
            head: pull.headRefOid.slice(0, 7),
            mergeable: pull.mergeable,
          })),
      })),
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
    throw new Error(`Usage: ${command()} [<spec number>] [--known <keys>]`);
  return {
    spec: spec === undefined ? undefined : Number(spec),
    known: values.known.split(",").filter(Boolean),
  };
}

async function main() {
  const args = readArgs();
  const clock: Clock = {
    sleep: () => delay(POLL_MS),
    log: (line) => console.error(line),
  };
  const spec = args.spec ?? (await findRunningSpec(cliGitHub, clock));
  if (spec === null) {
    console.log("No spec is running: no open issue has agent:implement-spec.");
    return;
  }
  const wake = await watchSpec(spec, args.known, cliGitHub, clock);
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
      command(spec, wake.known),
    ].join("\n"),
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href)
  await main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
