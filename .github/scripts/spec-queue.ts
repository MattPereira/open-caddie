import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { graphql, required, runGh } from "./expand-contract-github.ts";

export interface Dependency {
  number: number;
  open: boolean;
  completed: boolean;
}

export interface Ticket extends Dependency {
  labels: string[];
  openPulls: number[];
  dependencies: Dependency[];
  claimedAt: Date | null;
}

export interface Spec {
  number: number;
  open: boolean;
  labels: string[];
  tickets: Ticket[];
}

interface Relabel {
  add: string[];
  remove: string[];
}

export interface QueueGitHub {
  labelledSpec(): Promise<number | null>;
  parentOf(issue: number): Promise<number | null>;
  readSpec(spec: number): Promise<Spec>;
  ticketsBuilding(): Promise<number[]>;
  relabel(ticket: number, change: Relabel): Promise<void>;
  startBuild(spec: number, ticket: number): Promise<void>;
  comment(ticket: number, body: string): Promise<void>;
}

export type Wake = { spec: number } | { closed: number } | "clock";

export type Action =
  | { mode: "decompose"; spec: number }
  | {
      mode: "build";
      spec: number;
      start: number[];
      park: number[];
      release: number[];
    }
  | { mode: "idle" };

const SPEC_LABEL = "agent:implement-spec";
const QUEUED = "agent:queued";
const BLOCKED = "agent:blocked";
const IN_PROGRESS = "agent:in-progress";
const WORKFLOW = "agent-implement-spec.yml";
const MAX_BUILDS = 3;
const RUN_SHOWS_UP_WITHIN_MS = 10 * 60_000;
const IDLE: Action = { mode: "idle" };

export async function nextAction(
  wake: Wake,
  gh: QueueGitHub,
  now: Date,
  log: (line: string) => void = console.log,
): Promise<Action> {
  const building = await gh.ticketsBuilding();
  const spec = await specToWork(wake, gh);
  if (!spec) {
    log("No running spec to work. Nothing to do.");
    return IDLE;
  }
  if (!spec.open) {
    log(`Spec #${spec.number} is closed. Nothing to do.`);
    return IDLE;
  }
  if (spec.tickets.length === 0) {
    log(`Spec #${spec.number} has no tickets yet. This run splits it.`);
    return { mode: "decompose", spec: spec.number };
  }

  const open = spec.tickets.filter((ticket) => ticket.open);
  warnOfStuckDependents(open, log);
  noteParked(spec.number, open, log);
  warnOfUnlabelled(open, log);

  const claimed = spec.tickets.filter(isClaimed);
  const dead = claimed.filter((ticket) => buildDied(ticket, building, now));
  const places = Math.max(0, MAX_BUILDS - (claimed.length - dead.length));
  const start = open.filter(canStart).slice(0, places).map(toNumber);
  const deadAndOpen = dead.filter((ticket) => ticket.open);
  const park = deadAndOpen
    .filter((ticket) => ticket.openPulls.length === 0)
    .map(toNumber);
  const release = deadAndOpen
    .filter((ticket) => ticket.openPulls.length > 0)
    .map(toNumber);

  log(
    `Spec #${spec.number}: ${open.length} open ticket(s), ${MAX_BUILDS - places} of ${MAX_BUILDS} builds running. Starting: ${issueRefs(start) || "none"}.`,
  );
  if (start.length + park.length + release.length === 0) return IDLE;
  return { mode: "build", spec: spec.number, start, park, release };
}

export async function workQueue(
  wake: Wake,
  gh: QueueGitHub,
  now: Date,
  log: (line: string) => void = console.log,
): Promise<Action> {
  const action = await nextAction(wake, gh, now, log);
  if (action.mode !== "build") return action;

  const failed: number[] = [];
  const attempt = async (ticket: number, step: () => Promise<void>) => {
    try {
      await step();
    } catch (error) {
      failed.push(ticket);
      log(`::error::#${ticket}: ${error}`);
    }
  };
  for (const ticket of action.park)
    await attempt(ticket, () => parkTicket(ticket, gh));
  for (const ticket of action.release)
    await attempt(ticket, () => releaseShipped(ticket, gh));
  for (const ticket of action.start)
    await attempt(ticket, () => claimAndBuild(action.spec, ticket, gh));
  if (failed.length > 0)
    throw new Error(`Not started, parked or released: ${issueRefs(failed)}.`);
  return action;
}

async function claimAndBuild(spec: number, ticket: number, gh: QueueGitHub) {
  try {
    await gh.relabel(ticket, { add: [IN_PROGRESS], remove: [QUEUED] });
    await gh.startBuild(spec, ticket);
  } catch (error) {
    await gh.relabel(ticket, { add: [QUEUED], remove: [IN_PROGRESS] });
    throw error;
  }
}

async function parkTicket(ticket: number, gh: QueueGitHub) {
  await gh.relabel(ticket, { add: [BLOCKED, QUEUED], remove: [IN_PROGRESS] });
  await gh.comment(
    ticket,
    `This ticket was claimed, but no run is building it: the build died before it could report back. The queue skips it, and the tickets that depend on it wait. Take \`${BLOCKED}\` off to retry it, within about 15 minutes. <!-- factory:status -->`,
  );
}

async function releaseShipped(ticket: number, gh: QueueGitHub) {
  await gh.relabel(ticket, { add: [], remove: [IN_PROGRESS] });
  await gh.comment(
    ticket,
    "The build opened a PR, then died before it could report back. If no review of the PR has started, add `agent:review` to it. <!-- factory:status -->",
  );
}

async function specToWork(wake: Wake, gh: QueueGitHub): Promise<Spec | null> {
  if (wake === "clock") {
    const labelled = await gh.labelledSpec();
    return labelled === null ? null : gh.readSpec(labelled);
  }
  if ("spec" in wake) return gh.readSpec(wake.spec);
  const parent = await gh.parentOf(wake.closed);
  if (parent === null) return null;
  const spec = await gh.readSpec(parent);
  return spec.labels.includes(SPEC_LABEL) ? spec : null;
}

function toNumber(ticket: Dependency): number {
  return ticket.number;
}

function issueRefs(tickets: number[]): string {
  return tickets.map((ticket) => `#${ticket}`).join(", ");
}

function isClaimed(ticket: Ticket): boolean {
  return ticket.labels.includes(IN_PROGRESS);
}

function buildDied(ticket: Ticket, building: number[], now: Date): boolean {
  if (building.includes(ticket.number)) return false;
  const claimedFor = now.getTime() - (ticket.claimedAt?.getTime() ?? 0);
  return claimedFor >= RUN_SHOWS_UP_WITHIN_MS;
}

function canStart(ticket: Ticket): boolean {
  return (
    ticket.labels.includes(QUEUED) &&
    !ticket.labels.includes(BLOCKED) &&
    !isClaimed(ticket) &&
    ticket.openPulls.length === 0 &&
    ticket.dependencies.every((dependency) => dependency.completed)
  );
}

function warnOfStuckDependents(open: Ticket[], log: (line: string) => void) {
  for (const ticket of open) {
    const dropped = ticket.dependencies.filter((d) => !d.open && !d.completed);
    if (dropped.length === 0) continue;
    log(
      `::warning::#${ticket.number} waits on ${issueRefs(dropped.map(toNumber))}, closed without being completed. Remove that blocked-by link to let it start, or close it too.`,
    );
  }
}

function noteParked(spec: number, open: Ticket[], log: (line: string) => void) {
  const parked = open.filter((ticket) => ticket.labels.includes(BLOCKED));
  if (parked.length === 0) return;
  log(
    `::notice::Spec #${spec} has parked tickets: ${issueRefs(parked.map(toNumber))}. Take \`${BLOCKED}\` off one to retry it.`,
  );
}

function warnOfUnlabelled(open: Ticket[], log: (line: string) => void) {
  const unlabelled = open.filter(
    (ticket) =>
      ticket.openPulls.length === 0 &&
      ticket.labels.every((label) => label.startsWith("spec:")),
  );
  if (unlabelled.length === 0) return;
  log(
    `::warning::${issueRefs(unlabelled.map(toNumber))} can never start: no label says who builds them. Add \`${QUEUED}\` to have the factory build one.`,
  );
}

export function ticketBuiltBy(runTitle: string): number | null {
  const match = /^Build #(\d+) of spec #\d+$/.exec(runTitle);
  return match ? Number(match[1]) : null;
}

type State = "OPEN" | "CLOSED";

interface DependencyNode {
  number: number;
  state: State;
  stateReason: string | null;
}

interface TicketNode extends DependencyNode {
  labels: { nodes: { name: string }[] };
  closedByPullRequestsReferences: {
    nodes: { number: number; state: string }[];
  };
  blockedBy: { nodes: DependencyNode[] };
  timelineItems: { nodes: { createdAt: string; label: { name: string } }[] };
}

function toDependency(node: DependencyNode): Dependency {
  return {
    number: node.number,
    open: node.state === "OPEN",
    completed: node.state === "CLOSED" && node.stateReason === "COMPLETED",
  };
}

function toTicket(node: TicketNode): Ticket {
  const claim = node.timelineItems.nodes.findLast(
    (event) => event.label.name === IN_PROGRESS,
  );
  return {
    ...toDependency(node),
    labels: node.labels.nodes.map((label) => label.name),
    openPulls: node.closedByPullRequestsReferences.nodes
      .filter((pull) => pull.state === "OPEN")
      .map((pull) => pull.number),
    dependencies: node.blockedBy.nodes.map(toDependency),
    claimedAt: claim ? new Date(claim.createdAt) : null,
  };
}

export function cliQueueGitHub(repo: string, ref: string): QueueGitHub {
  const [owner, name] = repo.split("/");
  return {
    labelledSpec: async () => {
      const data = graphql<{
        repository: { issues: { nodes: { number: number }[] } };
      }>(
        `
          query ($owner: String!, $name: String!, $label: String!) {
            repository(owner: $owner, name: $name) {
              issues(
                first: 1
                states: OPEN
                labels: [$label]
                orderBy: { field: CREATED_AT, direction: DESC }
              ) {
                nodes {
                  number
                }
              }
            }
          }
        `,
        { owner, name, label: SPEC_LABEL },
      );
      return data.repository.issues.nodes[0]?.number ?? null;
    },
    parentOf: async (issue) => {
      const data = graphql<{
        repository: { issue: { parent: { number: number } | null } };
      }>(
        `
          query ($owner: String!, $name: String!, $issue: Int!) {
            repository(owner: $owner, name: $name) {
              issue(number: $issue) {
                parent {
                  number
                }
              }
            }
          }
        `,
        { owner, name, issue },
      );
      return data.repository.issue.parent?.number ?? null;
    },
    readSpec: async (spec) => {
      const data = graphql<{
        repository: {
          issue: {
            state: State;
            labels: { nodes: { name: string }[] };
            subIssues: { nodes: TicketNode[] };
          };
        };
      }>(
        `
          query ($owner: String!, $name: String!, $spec: Int!) {
            repository(owner: $owner, name: $name) {
              issue(number: $spec) {
                state
                labels(first: 100) {
                  nodes {
                    name
                  }
                }
                subIssues(first: 100) {
                  nodes {
                    number
                    state
                    stateReason
                    labels(first: 50) {
                      nodes {
                        name
                      }
                    }
                    closedByPullRequestsReferences(first: 20) {
                      nodes {
                        number
                        state
                      }
                    }
                    blockedBy(first: 50) {
                      nodes {
                        number
                        state
                        stateReason
                      }
                    }
                    timelineItems(itemTypes: [LABELED_EVENT], last: 50) {
                      nodes {
                        ... on LabeledEvent {
                          createdAt
                          label {
                            name
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        `,
        { owner, name, spec },
      );
      const { state, labels, subIssues } = data.repository.issue;
      return {
        number: spec,
        open: state === "OPEN",
        labels: labels.nodes.map((label) => label.name),
        tickets: subIssues.nodes.map(toTicket),
      };
    },
    ticketsBuilding: async () => {
      const runs: { displayTitle: string; status: string }[] = JSON.parse(
        runGh(
          "run",
          "list",
          `--repo=${repo}`,
          `--workflow=${WORKFLOW}`,
          "--event=workflow_dispatch",
          "--limit=100",
          "--json=displayTitle,status",
        ),
      );
      return runs
        .filter((run) => run.status !== "completed")
        .flatMap((run) => ticketBuiltBy(run.displayTitle) ?? []);
    },
    relabel: async (ticket, { add, remove }) => {
      const edit = (flag: string, labels: string[]) =>
        runGh(
          "issue",
          "edit",
          `${ticket}`,
          `--repo=${repo}`,
          `${flag}=${labels.join(",")}`,
        );
      try {
        if (add.length > 0) edit("--add-label", add);
        edit("--remove-label", remove);
      } finally {
        syncBoard(repo, ticket);
      }
    },
    startBuild: async (spec, ticket) => {
      runGh(
        "workflow",
        "run",
        WORKFLOW,
        `--repo=${repo}`,
        `--ref=${ref}`,
        `--raw-field=spec_issue=${spec}`,
        `--raw-field=ticket=${ticket}`,
      );
    },
    comment: async (ticket, body) => {
      runGh(
        "issue",
        "comment",
        `${ticket}`,
        `--repo=${repo}`,
        `--body=${body}`,
      );
    },
  };
}

function syncBoard(repo: string, issue: number) {
  try {
    runGh(
      "workflow",
      "run",
      "board-sync.yml",
      `--repo=${repo}`,
      `--raw-field=issue=${issue}`,
    );
  } catch (error) {
    console.log(`::warning::The board was not synced for #${issue}: ${error}`);
  }
}

function issueNumber(value: string, name: string): number {
  if (!/^\d+$/.test(value))
    throw new Error(`${name} must be a number, got "${value}".`);
  return Number(value);
}

export function wakeFrom(
  env: Partial<Record<"CLOSED_ISSUE" | "REQUESTED_SPEC", string>>,
): Wake {
  if (env.CLOSED_ISSUE)
    return { closed: issueNumber(env.CLOSED_ISSUE, "CLOSED_ISSUE") };
  if (env.REQUESTED_SPEC)
    return { spec: issueNumber(env.REQUESTED_SPEC, "REQUESTED_SPEC") };
  return "clock";
}

async function main() {
  const env = process.env;
  const action = await workQueue(
    wakeFrom(env),
    cliQueueGitHub(
      required(env.GH_REPO, "GH_REPO"),
      required(env.BUILD_REF, "BUILD_REF"),
    ),
    new Date(),
  );
  const outputs =
    action.mode === "decompose"
      ? `mode=decompose\nspec=${action.spec}`
      : `mode=${action.mode}`;
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `${outputs}\n`);
  else console.log(outputs);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
