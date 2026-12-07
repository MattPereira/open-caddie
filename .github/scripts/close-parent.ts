// See .github/workflows/close-parent.yml.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export interface Parent {
  number: number;
  open: boolean;
  children: { number: number; closed: boolean; completed: boolean }[];
}

export interface ParentGitHub {
  parentOf(issue: number): Promise<Parent | null>;
  close(parent: number, lastChild: number): Promise<void>;
  syncBoard(issue: number): Promise<void>;
}

// All children closed and at least one completed: a parent whose children
// were all closed as not planned or duplicate was abandoned, not finished.
export function isFinished(parent: Parent): boolean {
  return (
    parent.open &&
    parent.children.every((child) => child.closed) &&
    parent.children.some((child) => child.completed)
  );
}

// Walks up: closing a parent can finish its own parent, and a close by
// GITHUB_TOKEN fires no `closed` event to start this workflow again.
export async function closeFinishedParents(
  closed: number,
  gh: ParentGitHub,
  log: (line: string) => void = console.log,
): Promise<number[]> {
  const closedParents: number[] = [];
  let child = closed;
  for (;;) {
    const parent = await gh.parentOf(child);
    if (!parent) break;
    if (!isFinished(parent)) {
      log(`#${parent.number} stays open.`);
      break;
    }
    await gh.close(parent.number, child);
    log(`Closed #${parent.number}.`);
    closedParents.push(parent.number);
    child = parent.number;
  }
  for (const parent of closedParents) await gh.syncBoard(parent);
  return closedParents;
}

function runGh(...args: string[]): string {
  return execFileSync("gh", args, { encoding: "utf8" }).trim();
}

type State = "OPEN" | "CLOSED";
type Reason = "COMPLETED" | "NOT_PLANNED" | "DUPLICATE" | "REOPENED" | null;

export function cliParentGitHub(repo: string, runUrl: string): ParentGitHub {
  const [owner, name] = repo.split("/");
  return {
    parentOf: async (issue) => {
      const data = JSON.parse(
        runGh(
          "api",
          "graphql",
          "-f",
          `query=
            query ($owner: String!, $name: String!, $issue: Int!) {
              repository(owner: $owner, name: $name) {
                issue(number: $issue) {
                  parent {
                    number
                    state
                    subIssues(first: 100) {
                      nodes {
                        number
                        state
                        stateReason
                      }
                    }
                  }
                }
              }
            }`,
          "-f",
          `owner=${owner}`,
          "-f",
          `name=${name}`,
          "-F",
          `issue=${issue}`,
        ),
      ).data as {
        repository: {
          issue: {
            parent: {
              number: number;
              state: State;
              subIssues: {
                nodes: { number: number; state: State; stateReason: Reason }[];
              };
            } | null;
          };
        };
      };
      const parent = data.repository.issue.parent;
      if (!parent) return null;
      return {
        number: parent.number,
        open: parent.state === "OPEN",
        children: parent.subIssues.nodes.map((sub) => ({
          number: sub.number,
          closed: sub.state === "CLOSED",
          completed: sub.state === "CLOSED" && sub.stateReason === "COMPLETED",
        })),
      };
    },
    close: async (parent, lastChild) => {
      runGh(
        "issue",
        "close",
        String(parent),
        "--repo",
        repo,
        "--reason",
        "completed",
        "--comment",
        `Every sub-issue is closed; #${lastChild} was the last. Closed by [this run](${runUrl}).`,
      );
    },
    // ADR 0010: a workflow that changes an issue with GITHUB_TOKEN dispatches
    // the sync itself, and a failed dispatch fails nothing.
    syncBoard: async (issue) => {
      try {
        runGh(
          "workflow",
          "run",
          "board-sync.yml",
          "--repo",
          repo,
          "-f",
          `issue=${issue}`,
        );
      } catch {
        console.log(`::warning::Board sync for #${issue} not dispatched.`);
      }
    },
  };
}

function required(value: string | undefined, name: string): string {
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

async function main() {
  const env = process.env;
  const issue = required(env.ISSUE, "ISSUE");
  if (!/^\d+$/.test(issue))
    throw new Error(`ISSUE must be a number, got "${issue}".`);
  await closeFinishedParents(
    Number(issue),
    cliParentGitHub(required(env.GH_REPO, "GH_REPO"), env.RUN_URL ?? ""),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
