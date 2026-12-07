// The GitHub CLI adapter for board-sync.ts.
import { execFileSync } from "node:child_process";

export type Status =
  | "Triage"
  | "Ready for Agent"
  | "Queued"
  | "Ready for Human"
  | "Blocked"
  | "In progress"
  | "Needs Human"
  | "In review"
  | "Done";

export type Lane = "Factory" | "Local" | "Human";

export interface Issue {
  number: number;
  open: boolean;
  labels: string[];
  openClosingPulls: number;
  parent: number | null;
  // The labels of each open sub-issue.
  openSubIssues: string[][];
  openBlockers: number;
  // The open issues this one blocks.
  blocking: number[];
}

export interface Card {
  status: Status;
  lane: Lane | null;
}

export interface BoardGitHub {
  readIssue(issue: number): Promise<Issue>;
  openIssues(): Promise<number[]>;
  issuesClosedBy(pull: number): Promise<number[]>;
  // Adds the issue to the board first if it isn't there.
  setCard(issue: number, card: Card): Promise<void>;
}

export interface Board {
  owner: string;
  number: number;
}

function runGh(token: string, ...args: string[]): string {
  return execFileSync("gh", args, {
    encoding: "utf8",
    env: { ...process.env, GH_TOKEN: token },
  }).trim();
}

function graphql<T>(
  token: string,
  query: string,
  variables: Record<string, string | number>,
): T {
  const fields = Object.entries(variables).flatMap(([key, value]) => [
    typeof value === "number" ? "-F" : "-f",
    `${key}=${value}`,
  ]);
  return JSON.parse(
    runGh(token, "api", "graphql", "-f", `query=${query}`, ...fields),
  ).data;
}

interface SingleSelect {
  id: string;
  name: string;
  options: { id: string; name: string }[];
}

interface BoardFields {
  projectId: string;
  status: SingleSelect;
  lane: SingleSelect;
}

function optionId(field: SingleSelect, name: string): string {
  const option = field.options.find((o) => o.name === name);
  if (!option)
    throw new Error(`The board's ${field.name} field has no "${name}" option.`);
  return option.id;
}

// repoToken reads the repo; boardToken (BOARD_PAT) is used only on the
// project, since GITHUB_TOKEN can't write to a user-owned project.
export function cliBoardGitHub(
  repo: string,
  board: Board,
  tokens: { repoToken: string; boardToken: string },
): BoardGitHub {
  const [owner, name] = repo.split("/");
  const { repoToken, boardToken } = tokens;
  let fields: BoardFields | undefined;

  // Looked up by name: field and option ids change when an option is
  // recreated in the UI.
  function boardFields(): BoardFields {
    if (fields) return fields;
    const data = graphql<{
      // oxlint-disable-next-line local/player-domain-term -- GitHub's GraphQL field
      user: {
        projectV2: {
          id: string;
          fields: { nodes: Partial<SingleSelect>[] };
        };
      };
    }>(
      boardToken,
      `
        query ($owner: String!, $number: Int!) {
          user(login: $owner) {
            projectV2(number: $number) {
              id
              fields(first: 50) {
                nodes {
                  ... on ProjectV2SingleSelectField {
                    id
                    name
                    options {
                      id
                      name
                    }
                  }
                }
              }
            }
          }
        }
      `,
      { owner: board.owner, number: board.number },
    );
    const project = data.user.projectV2;
    const field = (fieldName: string) => {
      const found = project.fields.nodes.find((f) => f.name === fieldName);
      if (!found) throw new Error(`The board has no ${fieldName} field.`);
      return found as SingleSelect;
    };
    fields = {
      projectId: project.id,
      status: field("Status"),
      lane: field("Lane"),
    };
    return fields;
  }

  function issueNodeId(issue: number): string {
    return graphql<{ repository: { issue: { id: string } } }>(
      repoToken,
      `
        query ($owner: String!, $name: String!, $issue: Int!) {
          repository(owner: $owner, name: $name) {
            issue(number: $issue) {
              id
            }
          }
        }
      `,
      { owner, name, issue },
    ).repository.issue.id;
  }

  function setOption(itemId: string, field: SingleSelect, option: string) {
    graphql(
      boardToken,
      `
        mutation ($project: ID!, $item: ID!, $field: ID!, $option: String!) {
          updateProjectV2ItemFieldValue(
            input: {
              projectId: $project
              itemId: $item
              fieldId: $field
              value: { singleSelectOptionId: $option }
            }
          ) {
            clientMutationId
          }
        }
      `,
      {
        project: boardFields().projectId,
        item: itemId,
        field: field.id,
        option: optionId(field, option),
      },
    );
  }

  function clearField(itemId: string, field: SingleSelect) {
    graphql(
      boardToken,
      `
        mutation ($project: ID!, $item: ID!, $field: ID!) {
          clearProjectV2ItemFieldValue(
            input: { projectId: $project, itemId: $item, fieldId: $field }
          ) {
            clientMutationId
          }
        }
      `,
      { project: boardFields().projectId, item: itemId, field: field.id },
    );
  }

  return {
    readIssue: async (issue) => {
      const data = graphql<{
        repository: {
          issue: {
            state: "OPEN" | "CLOSED";
            labels: { nodes: { name: string }[] };
            closedByPullRequestsReferences: {
              nodes: { state: string }[];
            };
            parent: { number: number } | null;
            subIssues: {
              nodes: {
                state: "OPEN" | "CLOSED";
                labels: { nodes: { name: string }[] };
              }[];
            };
            blockedBy: { nodes: { state: "OPEN" | "CLOSED" }[] };
            blocking: {
              nodes: {
                number: number;
                state: "OPEN" | "CLOSED";
                repository: { nameWithOwner: string };
              }[];
            };
          };
        };
      }>(
        repoToken,
        `
          query ($owner: String!, $name: String!, $issue: Int!) {
            repository(owner: $owner, name: $name) {
              issue(number: $issue) {
                state
                labels(first: 100) {
                  nodes {
                    name
                  }
                }
                closedByPullRequestsReferences(first: 20) {
                  nodes {
                    state
                  }
                }
                parent {
                  number
                }
                subIssues(first: 50) {
                  nodes {
                    state
                    labels(first: 20) {
                      nodes {
                        name
                      }
                    }
                  }
                }
                blockedBy(first: 50) {
                  nodes {
                    state
                  }
                }
                blocking(first: 50) {
                  nodes {
                    number
                    state
                    repository {
                      nameWithOwner
                    }
                  }
                }
              }
            }
          }
        `,
        { owner, name, issue },
      );
      const node = data.repository.issue;
      return {
        number: issue,
        open: node.state === "OPEN",
        labels: node.labels.nodes.map((l) => l.name),
        openClosingPulls: node.closedByPullRequestsReferences.nodes.filter(
          (pull) => pull.state === "OPEN",
        ).length,
        parent: node.parent?.number ?? null,
        openSubIssues: node.subIssues.nodes
          .filter((sub) => sub.state === "OPEN")
          .map((sub) => sub.labels.nodes.map((l) => l.name)),
        openBlockers: node.blockedBy.nodes.filter(
          (blocker) => blocker.state === "OPEN",
        ).length,
        blocking: node.blocking.nodes
          .filter(
            // A blocked issue may be in another repo.
            (blocked) =>
              blocked.state === "OPEN" &&
              blocked.repository.nameWithOwner === repo,
          )
          .map((blocked) => blocked.number),
      };
    },
    openIssues: async () =>
      JSON.parse(
        runGh(
          repoToken,
          "issue",
          "list",
          "--repo",
          repo,
          "--state",
          "open",
          "--limit",
          "1000",
          "--json",
          "number",
          "--jq",
          "[.[].number]",
        ),
      ),
    issuesClosedBy: async (pull) =>
      graphql<{
        repository: {
          pullRequest: {
            closingIssuesReferences: {
              nodes: {
                number: number;
                repository: { nameWithOwner: string };
              }[];
            };
          };
        };
      }>(
        repoToken,
        `
          query ($owner: String!, $name: String!, $pull: Int!) {
            repository(owner: $owner, name: $name) {
              pullRequest(number: $pull) {
                closingIssuesReferences(first: 20) {
                  nodes {
                    number
                    repository {
                      nameWithOwner
                    }
                  }
                }
              }
            }
          }
        `,
        { owner, name, pull },
      )
        .repository.pullRequest.closingIssuesReferences.nodes.filter(
          // A PR may close an issue in another repo.
          (n) => n.repository.nameWithOwner === repo,
        )
        .map((n) => n.number),
    setCard: async (issue, card) => {
      const { projectId, status, lane } = boardFields();
      // Returns the existing item when the issue is already on the board.
      const itemId = graphql<{
        addProjectV2ItemById: { item: { id: string } };
      }>(
        boardToken,
        `
          mutation ($project: ID!, $content: ID!) {
            addProjectV2ItemById(
              input: { projectId: $project, contentId: $content }
            ) {
              item {
                id
              }
            }
          }
        `,
        { project: projectId, content: issueNodeId(issue) },
      ).addProjectV2ItemById.item.id;
      setOption(itemId, status, card.status);
      if (card.lane) setOption(itemId, lane, card.lane);
      else clearField(itemId, lane);
    },
  };
}
