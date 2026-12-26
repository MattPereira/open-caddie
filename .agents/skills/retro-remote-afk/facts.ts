import type { Gh, RemoteAfkRun } from "./runs.ts";
import type { Usage } from "./usage.ts";

export type Labelled = { name: string; at: string };

export type PullFacts = {
  number: number;
  state: "OPEN" | "CLOSED" | "MERGED";
  personCommits: string[];
  labelled: Labelled[];
};

export type Review = { requestedChanges: boolean; pushedFixes: boolean };

type Loaded = "issuesOf" | "pullsOf" | "labelsOf" | "reviewOf";

export type Facts = {
  issuesOf: IssuesByRun;
  pullsOf: Map<string, PullFacts[]>;
  labelsOf: Map<number, Labelled[]>;
  reviewOf: Map<string, Review>;
  usageOf: Map<string, Usage> | null;
  uploadFailed: Set<string>;
};

const RUN_LINK = /\[(?:Remote AFK|logs|Run)\]\([^)\s]*\/actions\/runs\/(\d+)/gi;

export type RunMentions = {
  issues: number[];
  pull?: number;
  texts: string[];
};

export type IssuesByRun = Map<string, number[]>;

export const issuesByRunId = (
  mentions: RunMentions[],
): IssuesByRun => {
  const found = new Map<string, Set<number>>();
  for (const { issues, texts } of mentions) {
    for (const text of texts) {
      for (const [, runId] of text.matchAll(RUN_LINK)) {
        const runIssues = found.get(runId) ?? new Set<number>();
        for (const issue of issues) runIssues.add(issue);
        found.set(runId, runIssues);
      }
    }
  }
  return new Map(
    [...found].map(([runId, issues]) => [
      runId,
      [...issues].toSorted((a, b) => a - b),
    ]),
  );
};

type Commented = { comments: { body: string }[] };
type ListedIssue = Commented & { number: number };
type ListedPr = Commented & {
  number: number;
  body: string;
  closingIssuesReferences: { number: number }[];
};

export const listRunMentions = async (
  since: string,
  gh: Gh,
): Promise<RunMentions[]> => {
  const search = [
    "--state",
    "all",
    "--search",
    `updated:>=${since}`,
    "--limit",
    "1000",
  ];
  const [issuesJson, prsJson] = await Promise.all([
    gh(["issue", "list", ...search, "--json", "number,comments"]),
    gh([
      "pr",
      "list",
      ...search,
      "--json",
      "number,body,comments,closingIssuesReferences",
    ]),
  ]);
  const issues = JSON.parse(issuesJson) as ListedIssue[];
  const prs = JSON.parse(prsJson) as ListedPr[];
  return [
    ...issues.map((issue) => ({
      issues: [issue.number],
      texts: issue.comments.map((comment) => comment.body),
    })),
    ...prs.map((pr) => ({
      issues: pr.closingIssuesReferences.map((issue) => issue.number),
      pull: pr.number,
      texts: [pr.body, ...pr.comments.map((comment) => comment.body)],
    })),
  ];
};

const linkedRuns = (text: string): string[] =>
  [...text.matchAll(RUN_LINK)].map(([, runId]) => runId);

const pullNumbersByRunId = (
  mentions: RunMentions[],
): Map<string, Set<number>> => {
  const found = new Map<string, Set<number>>();
  for (const { pull, texts } of mentions) {
    if (pull === undefined) continue;
    for (const runId of texts.flatMap(linkedRuns)) {
      found.set(runId, (found.get(runId) ?? new Set()).add(pull));
    }
  }
  return found;
};

const VERDICT = /^## (?:Standards|Spec): /m;
const REQUESTED_CHANGES = /^## (?:Standards|Spec): CHANGES REQUESTED/m;
const PUSHED_FIX = /^- \*\*.+\*\*, in [0-9a-f]{7,40}:/m;

const reviewsByRunId = (mentions: RunMentions[]): Map<string, Review> =>
  new Map(
    mentions
      .flatMap(({ texts }) => texts)
      .filter((text) => VERDICT.test(text))
      .flatMap((text) => {
        const review = {
          requestedChanges: REQUESTED_CHANGES.test(text),
          pushedFixes: PUSHED_FIX.test(text),
        };
        return linkedRuns(text)
          .slice(0, 1)
          .map((runId): [string, Review] => [runId, review]);
      }),
  );

type LabelNodes = {
  timelineItems: { nodes: { createdAt: string; label: { name: string } }[] };
};
type PullNode = LabelNodes & {
  state: PullFacts["state"];
  commits: {
    nodes: {
      commit: {
        authoredDate: string;
        author: { email: string };
        parents: { totalCount: number };
      };
    }[];
  };
};

const LABELS =
  "timelineItems(last: 100, itemTypes: [LABELED_EVENT]) { nodes { ... on LabeledEvent { createdAt label { name } } } }";
const PULL = `state commits(last: 100) { nodes { commit { authoredDate author { email } parents { totalCount } } } } ${LABELS}`;
const BOT_EMAIL = /\[bot\]@users\.noreply\.github\.com$/;
const NODES_PER_QUERY = 20;

const labelledIn = ({ timelineItems }: LabelNodes): Labelled[] =>
  timelineItems.nodes.map(({ label, createdAt }) => ({
    name: label.name,
    at: createdAt,
  }));

const pullFacts = (number: number, node: PullNode): PullFacts => ({
  number,
  state: node.state,
  personCommits: node.commits.nodes
    .filter(
      ({ commit }) =>
        !BOT_EMAIL.test(commit.author.email) && commit.parents.totalCount < 2,
    )
    .map(({ commit }) => commit.authoredDate),
  labelled: labelledIn(node),
});

const queryNodes = async (
  selections: string[],
  gh: Gh,
): Promise<Record<string, LabelNodes | PullNode>> => {
  const batches = Array.from(
    { length: Math.ceil(selections.length / NODES_PER_QUERY) },
    (_, i) =>
      selections.slice(i * NODES_PER_QUERY, (i + 1) * NODES_PER_QUERY),
  );
  const answers = await Promise.all(
    batches.map(async (batch) => {
      const query = `query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { ${batch.join(" ")} } }`;
      const answer = await gh([
        "api",
        "graphql",
        "-F",
        "owner={owner}",
        "-F",
        "name={repo}",
        "-f",
        `query=${query}`,
      ]);
      return (
        JSON.parse(answer) as {
          data: { repository: Record<string, LabelNodes | PullNode> };
        }
      ).data.repository;
    }),
  );
  return Object.assign({}, ...answers);
};

export const loadFacts = async (
  runs: RemoteAfkRun[],
  mentions: RunMentions[],
  gh: Gh,
): Promise<Pick<Facts, Loaded>> => {
  const issuesOf = issuesByRunId(mentions);
  const pullNumbersOf = pullNumbersByRunId(mentions);
  const runIds = [...new Set(runs.map((run) => run.runId))];
  const issues = new Set(runIds.flatMap((id) => issuesOf.get(id) ?? []));
  const pulls = new Set(
    runIds.flatMap((id) => [...(pullNumbersOf.get(id) ?? [])]),
  );
  const nodes = await queryNodes(
    [
      ...[...issues].map((n) => `issue${n}: issue(number: ${n}) { ${LABELS} }`),
      ...[...pulls].map(
        (n) => `pull${n}: pullRequest(number: ${n}) { ${PULL} }`,
      ),
    ],
    gh,
  );
  const factsOf = (n: number) => pullFacts(n, nodes[`pull${n}`] as PullNode);
  return {
    issuesOf,
    pullsOf: new Map(
      runIds.map((id) => [id, [...(pullNumbersOf.get(id) ?? [])].map(factsOf)]),
    ),
    labelsOf: new Map(
      [...issues].map((n) => [n, labelledIn(nodes[`issue${n}`])]),
    ),
    reviewOf: reviewsByRunId(mentions),
  };
};
