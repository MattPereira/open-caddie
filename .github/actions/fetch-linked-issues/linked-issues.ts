import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export type Association =
  | "OWNER"
  | "MEMBER"
  | "COLLABORATOR"
  | "CONTRIBUTOR"
  | "FIRST_TIME_CONTRIBUTOR"
  | "FIRST_TIMER"
  | "MANNEQUIN"
  | "NONE";

export interface IssueComment {
  author: string;
  createdAt: string;
  authorAssociation: Association;
  body: string;
}

export interface Issue {
  kind: "Issue" | "PR";
  title: string;
  state: string;
  authorAssociation: Association;
  body: string;
  parent: number | null;
  comments: IssueComment[];
}

type ReadIssue = (number: number) => Promise<Issue | null>;

const MAX_ISSUES = 15;
const MAX_CHARACTERS = 6000;
const STATUS_COMMENT = "<!-- factory:status -->";
const REFERENCE = /(?<![a-z0-9&])#([1-9]\d{0,6})(?![a-z0-9])/gi;

function hasWriteAccess(association: Association): boolean {
  return ["OWNER", "MEMBER", "COLLABORATOR"].includes(association);
}

function keptComments(issue: Issue): IssueComment[] {
  return issue.comments.filter(
    (comment) =>
      hasWriteAccess(comment.authorAssociation) &&
      !comment.body.includes(STATUS_COMMENT),
  );
}

function references(ticket: Issue): number[] {
  return [ticket, ...keptComments(ticket)].flatMap(({ body }) =>
    [...body.matchAll(REFERENCE)].map(([, n]) => Number(n)),
  );
}

function interleave(lists: number[][]): number[] {
  const longest = Math.max(0, ...lists.map((list) => list.length));
  return Array.from({ length: longest }, (_, i) =>
    lists.flatMap((list) => list.slice(i, i + 1)),
  ).flat();
}

function cut(text: string): string {
  const over = text.length - MAX_CHARACTERS;
  if (over <= 0) return text;
  return `${text.slice(0, MAX_CHARACTERS)}\n\n[Cut here: ${over} more characters left out.]`;
}

function withComments(number: number, issue: Issue): string {
  const comments = keptComments(issue).map(
    (c) => `### ${c.author} (${c.createdAt})\n\n${c.body}`,
  );
  return [
    issue.body,
    ...(comments.length ? [`## Comments on #${number}`, ...comments] : []),
  ].join("\n\n");
}

export async function ticketMarkdown(
  number: number,
  read: ReadIssue,
): Promise<string> {
  const ticket = await read(number);
  if (!ticket) throw new Error(`#${number} is not an issue or PR.`);
  return `# Ticket #${number}: ${ticket.title}\n\n${withComments(number, ticket)}\n`;
}

function section(
  number: number,
  issue: Issue | null,
  children: number[],
): string {
  if (!issue)
    return `# #${number}\n\nNot found: no issue or PR has this number.`;
  if (!hasWriteAccess(issue.authorAssociation))
    return `# #${number}\n\nLeft out: its author has no write access to this repo.`;

  const parentOf = children.length
    ? ` Parent of ${children.map((n) => `#${n}`).join(", ")}.`
    : "";
  return `# #${number}: ${issue.title}\n\n${issue.kind}, ${issue.state}.${parentOf}\n\n${cut(withComments(number, issue))}`;
}

export async function linkedIssuesMarkdown(
  ticketNumbers: number[],
  read: ReadIssue,
): Promise<string> {
  const tickets: { number: number; issue: Issue }[] = [];
  for (const number of ticketNumbers) {
    const issue = await read(number);
    if (issue) tickets.push({ number, issue });
  }

  const linked = [
    ...new Set([
      ...tickets.flatMap(({ issue }) => issue.parent ?? []),
      ...interleave(
        tickets.map(({ issue }) => [...new Set(references(issue))]),
      ),
    ]),
  ].filter((number) => !ticketNumbers.includes(number));
  if (linked.length === 0) return "No linked issues.\n";

  const sections: string[] = [];
  for (const number of linked.slice(0, MAX_ISSUES)) {
    const children = tickets
      .filter(({ issue }) => issue.parent === number)
      .map((ticket) => ticket.number);
    sections.push(section(number, await read(number), children));
  }
  const leftOut = linked.slice(MAX_ISSUES);
  if (leftOut.length)
    sections.push(
      `Left out, over the limit of ${MAX_ISSUES}: ${leftOut.map((n) => `#${n}`).join(", ")}.`,
    );
  return `${sections.join("\n\n")}\n`;
}

interface CommentPage {
  nodes: {
    author: { login: string } | null;
    createdAt: string;
    authorAssociation: Association;
    body: string;
  }[];
}

interface IssueNode {
  __typename: "Issue" | "PullRequest";
  title: string;
  state: "OPEN" | "CLOSED" | "MERGED";
  stateReason?: string | null;
  authorAssociation: Association;
  body: string;
  parent?: { number: number; repository: { nameWithOwner: string } } | null;
  comments: CommentPage;
}

interface Page {
  data?: { repository: { issueOrPullRequest: IssueNode | null } | null };
  errors?: { type?: string; path?: (string | number)[] }[];
}

const QUERY = `
  query ($owner: String!, $name: String!, $number: Int!, $endCursor: String) {
    repository(owner: $owner, name: $name) {
      issueOrPullRequest(number: $number) {
        __typename
        ... on Issue {
          title
          state
          stateReason
          authorAssociation
          body
          parent {
            number
            repository {
              nameWithOwner
            }
          }
          comments(first: 100, after: $endCursor) {
            ...page
          }
        }
        ... on PullRequest {
          title
          state
          authorAssociation
          body
          comments(first: 100, after: $endCursor) {
            ...page
          }
        }
      }
    }
  }
  fragment page on IssueCommentConnection {
    pageInfo {
      hasNextPage
      endCursor
    }
    nodes {
      author {
        login
      }
      createdAt
      authorAssociation
      body
    }
  }
`;

function isNotFound(error: unknown): boolean {
  const stdout = (error as { stdout?: string }).stdout;
  if (!stdout) return false;
  let pages: Page[];
  try {
    pages = JSON.parse(stdout);
  } catch {
    return false;
  }
  const errors = pages.flatMap((page) => page.errors ?? []);
  return (
    errors.length > 0 &&
    errors.every(
      (e) => e.type === "NOT_FOUND" && e.path?.includes("issueOrPullRequest"),
    )
  );
}

function cliReadIssue(repo: string): ReadIssue {
  const [owner, name] = repo.split("/");
  return async (number) => {
    let pages: Page[];
    try {
      pages = JSON.parse(
        execFileSync(
          "gh",
          [
            "api",
            "graphql",
            "--paginate",
            "--slurp",
            "-f",
            `query=${QUERY}`,
            "-f",
            `owner=${owner}`,
            "-f",
            `name=${name}`,
            "-F",
            `number=${number}`,
          ],
          {
            encoding: "utf8",
            maxBuffer: 64 * 1024 * 1024,
            stdio: ["ignore", "pipe", "pipe"],
          },
        ),
      );
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
    const nodes = pages.flatMap(
      (page) => page.data?.repository?.issueOrPullRequest ?? [],
    );
    const [node] = nodes;
    if (!node) return null;
    const reason = node.stateReason?.toLowerCase().replaceAll("_", " ");
    return {
      kind: node.__typename === "Issue" ? "Issue" : "PR",
      title: node.title,
      state:
        node.state.toLowerCase() +
        (node.state === "CLOSED" && reason ? ` as ${reason}` : ""),
      authorAssociation: node.authorAssociation,
      body: node.body,
      parent:
        node.parent?.repository.nameWithOwner === repo
          ? node.parent.number
          : null,
      comments: nodes.flatMap((page) =>
        page.comments.nodes.map((comment) => ({
          ...comment,
          author: comment.author?.login ?? "ghost",
        })),
      ),
    };
  };
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

async function main() {
  const ticketNumbers: unknown = JSON.parse(required("ISSUES"));
  if (!Array.isArray(ticketNumbers) || !ticketNumbers.every(Number.isInteger))
    throw new Error("ISSUES must be a JSON array of issue numbers.");
  const linkedIssuesFile = required("OUTPUT_FILE");
  const read = cliReadIssue(required("GH_REPO"));

  const ticketFile = process.env.TICKET_FILE;
  if (ticketFile) {
    if (ticketNumbers.length !== 1)
      throw new Error("TICKET_FILE takes exactly one ticket in ISSUES.");
    const ticket = await ticketMarkdown(ticketNumbers[0], read);
    writeFileSync(ticketFile, ticket);
    console.log(`Wrote the ticket to ${ticketFile}:\n${ticket}`);
  }

  const markdown = await linkedIssuesMarkdown(ticketNumbers, read);
  writeFileSync(linkedIssuesFile, markdown);
  console.log(`Wrote ${markdown.length} characters to ${linkedIssuesFile}:`);
  console.log((markdown.match(/^# #\d+/gm) ?? ["no linked issues"]).join("\n"));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
