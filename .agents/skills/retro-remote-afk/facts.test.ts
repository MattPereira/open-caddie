import { describe, expect, it } from "vitest";

import { type RunMentions, issuesByRunId, loadFacts } from "./facts";
import type { RemoteAfkRun } from "./runs";
import { repoUrl, runLink } from "./runs.fixtures";

describe("issuesByRunId", () => {
  it("finds a run's issue in its status comment, and through the PR it opened or reviewed", () => {
    expect(
      issuesByRunId([
        {
          issues: [571],
          texts: [
            `Implementer run **success** — [logs](${repoUrl}/actions/runs/1). <!-- factory:status -->`,
          ],
        },
        {
          issues: [571],
          texts: [
            `| Closes #571 | ${runLink("Remote AFK", "1")} |`,
            `| ${runLink("Remote AFK", "2")} |`,
          ],
        },
      ]),
    ).toEqual(
      new Map([
        ["1", [571]],
        ["2", [571]],
      ]),
    );
  });

  it("gives an explore run every issue of its batch", () => {
    expect(
      issuesByRunId([
        { issues: [9], texts: [`_Ready._ [Logs](${repoUrl}/actions/runs/3)`] },
        { issues: [4], texts: [`_Ready._ [Logs](${repoUrl}/actions/runs/3)`] },
      ]).get("3"),
    ).toEqual([4, 9]);
  });

  it("ignores a run cited as evidence rather than linked by the factory", () => {
    expect(
      issuesByRunId([
        { issues: [700], texts: [`- ${runLink("3/1", "3")}, review of PR #5`] },
      ]),
    ).toEqual(new Map());
  });

  it("knows a run that a PR closing no issue links to, with no issue", () => {
    expect(
      issuesByRunId([{ issues: [], texts: [runLink("Remote AFK", "8")] }]),
    ).toEqual(new Map([["8", []]]));
  });
});

const run = (runId: string, workflow = "review"): RemoteAfkRun => ({
  runId,
  id: `${runId}/1`,
  workflow,
  title: "",
  startedAt: "2026-12-16T10:00:00Z",
  conclusion: "success",
  url: "",
  readFrom: "langfuse",
});

const verdict = (runId: string, standards: string, spec: string, fixes = "") =>
  [
    "| Author | Trace |",
    "| --- | --- |",
    `| ${runLink("Remote AFK", runId)} | [Langfuse](https://us.cloud.langfuse.com) |`,
    "",
    "---",
    "",
    `## Standards: ${standards}`,
    "No hard breaks of a documented standard.",
    fixes,
    `## Spec: ${spec}`,
    'Every "Done when" item is met.',
  ].join("\n");

const FIXED =
  "**Fixed**\n\n- **Two rules matched schema.ts**, in f665e14: Duplicated Code\n";
const LEFT = "**Left**\n\n- **layout may import a route**, at `a.cjs:113`\n";

const commit = (email: string, authoredDate: string, parents = 1) => ({
  commit: {
    authoredDate,
    author: { email },
    parents: { totalCount: parents },
  },
});
const BOT = "agent-factory[bot]@users.noreply.github.com";
const PERSON = "matt@example.com";
const labelled = (name: string, createdAt: string) => ({
  label: { name },
  createdAt,
});

const load = (
  mentions: RunMentions[],
  runs: RemoteAfkRun[],
  nodes: Record<string, unknown> = {},
) => {
  const queries: string[] = [];
  const gh = async (args: string[]) => {
    const query = args.find((arg) => arg.startsWith("query=")) ?? "";
    queries.push(query);
    const asked = [...query.matchAll(/(\w+): (?:issue|pullRequest)\(/g)];
    const repository = Object.fromEntries(
      asked.map(([, alias]) => [
        alias,
        nodes[alias] ?? {
          state: "MERGED",
          commits: { nodes: [] },
          timelineItems: { nodes: [] },
        },
      ]),
    );
    return JSON.stringify({ data: { repository } });
  };
  return { queries, facts: loadFacts(runs, mentions, gh) };
};

describe("loadFacts", () => {
  it("reads a PR's state, labels and the commits a person made, without merges", async () => {
    const { facts } = load(
      [{ issues: [7], pull: 70, texts: [runLink("Remote AFK", "1")] }],
      [run("1")],
      {
        pull70: {
          state: "CLOSED",
          commits: {
            nodes: [
              commit(BOT, "2026-12-16T10:01:00Z"),
              commit(PERSON, "2026-12-16T10:02:00Z"),
              commit(PERSON, "2026-12-16T10:03:00Z", 2),
            ],
          },
          timelineItems: {
            nodes: [labelled("agent:blocked", "2026-12-16T10:04:00Z")],
          },
        },
        issue7: {
          timelineItems: {
            nodes: [labelled("needs-a-human", "2026-12-16T10:05:00Z")],
          },
        },
      },
    );
    expect(await facts).toMatchObject({
      issuesOf: new Map([["1", [7]]]),
      pullsOf: new Map([
        [
          "1",
          [
            {
              number: 70,
              state: "CLOSED",
              personCommits: ["2026-12-16T10:02:00Z"],
              labelled: [
                { name: "agent:blocked", at: "2026-12-16T10:04:00Z" },
              ],
            },
          ],
        ],
      ]),
      labelsOf: new Map([
        [7, [{ name: "needs-a-human", at: "2026-12-16T10:05:00Z" }]],
      ]),
    });
  });

  it("asks only about the issues and PRs of the waiting runs", async () => {
    const { facts, queries } = load(
      [
        { issues: [7], pull: 70, texts: [runLink("Remote AFK", "1")] },
        { issues: [8], pull: 80, texts: [runLink("Remote AFK", "2")] },
      ],
      [run("1")],
    );
    await facts;
    expect(queries.join()).toContain("pullRequest(number: 70)");
    expect(queries.join()).not.toMatch(/number: 80?\)/);
  });

  it("asks GitHub nothing when no run links to an issue or PR", async () => {
    const { facts, queries } = load([], [run("1")]);
    await facts;
    expect(queries).toEqual([]);
  });

  it("asks about 20 issues and PRs at a time", async () => {
    const ids = Array.from({ length: 45 }, (_, i) => `${i + 1}`);
    const { facts, queries } = load(
      ids.map((id) => ({
        issues: [Number(id)],
        texts: [runLink("logs", id)],
      })),
      ids.map((id) => run(id)),
    );
    expect((await facts).labelsOf.size).toBe(45);
    expect(queries).toHaveLength(3);
  });

  it.each([
    ["both axes passed", verdict("1", "PASS", "PASS", LEFT), false, false],
    ["Standards failed", verdict("1", "CHANGES REQUESTED", "PASS"), true, false],
    ["Spec failed", verdict("1", "PASS", "CHANGES REQUESTED"), true, false],
    ["it pushed a fix", verdict("1", "PASS", "PASS", FIXED), false, true],
  ])(
    "reads the review's verdict when %s",
    async (_, text, requestedChanges, pushedFixes) => {
      const { facts } = load(
        [{ issues: [], pull: 70, texts: ["Looks fine.", text] }],
        [run("1")],
      );
      expect((await facts).reviewOf).toEqual(
        new Map([["1", { requestedChanges, pushedFixes }]]),
      );
    },
  );

  it("keeps each review's verdict apart on a PR reviewed twice", async () => {
    const { facts } = load(
      [
        {
          issues: [],
          pull: 70,
          texts: [
            verdict("1", "PASS", "CHANGES REQUESTED"),
            verdict("2", "PASS", "PASS"),
          ],
        },
      ],
      [run("1"), run("2")],
    );
    const { reviewOf } = await facts;
    expect(reviewOf.get("1")?.requestedChanges).toBe(true);
    expect(reviewOf.get("2")?.requestedChanges).toBe(false);
  });
});
