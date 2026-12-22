import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { graphql, required } from "./expand-contract-github.ts";

export interface Dependency {
  number: number;
  open: boolean;
  completed: boolean;
}

export interface Ticket extends Dependency {
  labels: string[];
  openPulls: number[];
  dependencies: Dependency[];
}

export interface Spec {
  number: number;
  open: boolean;
  labels: string[];
  tickets: Ticket[];
}

export interface QueueGitHub {
  labelledSpec(): Promise<number | null>;
  parentOf(issue: number): Promise<number | null>;
  readSpec(spec: number): Promise<Spec>;
}

export type Wake = { spec: number } | { closed: number } | "clock";

export type Action =
  | { mode: "decompose"; spec: number }
  | { mode: "implement"; spec: number; ticket: number }
  | { mode: "idle" };

const SPEC_LABEL = "agent:implement-spec";
const QUEUED = "agent:queued";
const BLOCKED = "agent:blocked";
const IDLE: Action = { mode: "idle" };

export async function nextAction(
  wake: Wake,
  gh: QueueGitHub,
  log: (line: string) => void = console.log,
): Promise<Action> {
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

  const next = open.find(canStart);
  if (!next) {
    log(
      `Spec #${spec.number} has ${open.length} open ticket(s), and none can start.`,
    );
    return IDLE;
  }
  log(`Spec #${spec.number}: #${next.number} can start.`);
  return { mode: "implement", spec: spec.number, ticket: next.number };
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

function canStart(ticket: Ticket): boolean {
  return (
    ticket.open &&
    ticket.labels.includes(QUEUED) &&
    !ticket.labels.includes(BLOCKED) &&
    ticket.openPulls.length === 0 &&
    ticket.dependencies.every((dependency) => dependency.completed)
  );
}

function warnOfStuckDependents(open: Ticket[], log: (line: string) => void) {
  for (const ticket of open) {
    const dropped = ticket.dependencies.filter((d) => !d.open && !d.completed);
    if (dropped.length === 0) continue;
    const names = dropped.map((d) => `#${d.number}`).join(", ");
    log(
      `::warning::#${ticket.number} waits on ${names}, closed without being completed. Remove that blocked-by link to let it start, or close it too.`,
    );
  }
}

function noteParked(spec: number, open: Ticket[], log: (line: string) => void) {
  const parked = open.filter((ticket) => ticket.labels.includes(BLOCKED));
  if (parked.length === 0) return;
  const names = parked.map((ticket) => `#${ticket.number}`).join(", ");
  log(
    `::notice::Spec #${spec} has parked tickets: ${names}. Take \`${BLOCKED}\` off one to retry it.`,
  );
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
}

function toDependency(node: DependencyNode): Dependency {
  return {
    number: node.number,
    open: node.state === "OPEN",
    completed: node.state === "CLOSED" && node.stateReason === "COMPLETED",
  };
}

function toTicket(node: TicketNode): Ticket {
  return {
    ...toDependency(node),
    labels: node.labels.nodes.map((label) => label.name),
    openPulls: node.closedByPullRequestsReferences.nodes
      .filter((pull) => pull.state === "OPEN")
      .map((pull) => pull.number),
    dependencies: node.blockedBy.nodes.map(toDependency),
  };
}

export function cliQueueGitHub(repo: string): QueueGitHub {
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
  };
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
  const action = await nextAction(
    wakeFrom(env),
    cliQueueGitHub(required(env.GH_REPO, "GH_REPO")),
  );
  const outputs = Object.entries(action).map(
    ([key, value]) => `${key}=${value}`,
  );
  if (env.GITHUB_OUTPUT)
    appendFileSync(env.GITHUB_OUTPUT, `${outputs.join("\n")}\n`);
  else console.log(outputs.join("\n"));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
