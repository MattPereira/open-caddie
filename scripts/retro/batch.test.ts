import { describe, expect, it } from "vitest";

import { countLines, retroBatch, summarizeBatch, summarizeRun } from "./batch";
import type { Facts, PullFacts } from "./facts";
import { type RemoteAfkRun, runsToRetro } from "./runs";
import { listed, now, repoUrl } from "./runs.fixtures";

describe("summarizeRun", () => {
  it("says where to read a traced run", () => {
    const [run] = runsToRetro(
      [listed("5", "2026-12-16T10:00:00Z")],
      repoUrl,
      now,
    );
    expect(summarizeRun(run)).toBe(
      `5/1 implement, Issue 5: success, 2026-12-16T10:00:00Z. ${repoUrl}/actions/runs/5/attempts/1\n  read from Langfuse, tag run:5/1`,
    );
  });

  it("names the pull for a run read from its artifact", () => {
    const [run] = runsToRetro(
      [listed("5", "2026-12-10T10:00:00Z", ["Upload the Remote AFK run"], 2)],
      repoUrl,
      now,
    );
    expect(summarizeRun(run)).toMatch(
      /\n {2}read from artifact \(ran before tracing shipped\): pnpm retro:pull 5$/,
    );
  });
});

const waiting = (id: string, day: number, runId = id): RemoteAfkRun => ({
  runId,
  id,
  workflow: "implement",
  title: `Run ${id}`,
  startedAt: `2026-12-${String(day).padStart(2, "0")}T10:00:00Z`,
  conclusion: "failure",
  url: `${repoUrl}/actions/runs/${runId}/attempts/1`,
  readFrom: "langfuse",
});

const facts = (known: Partial<Facts> = {}): Facts => ({
  issuesOf: new Map(),
  pullsOf: new Map(),
  labelsOf: new Map(),
  reviewOf: new Map(),
  usageOf: null,
  uploadFailed: new Set(),
  ...known,
});

const ids = (batch: ReturnType<typeof retroBatch>) =>
  batch.groups.map((group) => [group.issue, group.runs.map((run) => run.id)]);

describe("retroBatch", () => {
  it("takes the 3 oldest issues, each whole", () => {
    const runs = Array.from({ length: 23 }, (_, i) =>
      waiting(`${i + 1}/1`, i + 1, `${i + 1}`),
    );
    const issueOf = (runId: number) => 100 + Math.ceil(runId / 3);
    const batch = retroBatch(
      runs.toReversed(),
      facts({
        issuesOf: new Map(
          runs.map((run) => [run.runId, [issueOf(Number(run.runId))]]),
        ),
      }),
    );
    expect(ids(batch)).toEqual([
      [101, ["1/1", "2/1", "3/1"]],
      [102, ["4/1", "5/1", "6/1"]],
      [103, ["7/1", "8/1", "9/1"]],
    ]);
    expect(batch.waiting).toBe(14);
  });

  it("places an issue by its oldest run, and takes its newer runs with it", () => {
    const runs = [
      waiting("1/1", 1, "1"),
      waiting("2/1", 2, "2"),
      waiting("3/1", 3, "3"),
      waiting("4/1", 4, "4"),
      waiting("5/1", 20, "5"),
    ];
    const batch = retroBatch(
      runs,
      facts({
        issuesOf: new Map([
          ["1", [7]],
          ["2", [8]],
          ["3", [9]],
          ["4", [10]],
          ["5", [7]],
        ]),
      }),
    );
    expect(ids(batch)).toEqual([
      [7, ["1/1", "5/1"]],
      [8, ["2/1"]],
      [9, ["3/1"]],
    ]);
    expect(batch.waiting).toBe(1);
  });

  it("caps issues, not runs", () => {
    const runs = Array.from({ length: 12 }, (_, i) =>
      waiting(`5/${i + 1}`, i + 1, "5"),
    );
    const batch = retroBatch(
      [...runs, waiting("6/1", 13, "6")],
      facts({
        issuesOf: new Map([
          ["5", [40]],
          ["6", [41]],
        ]),
      }),
    );
    expect(ids(batch)).toEqual([
      [40, runs.map((run) => run.id)],
      [41, ["6/1"]],
    ]);
    expect(batch.waiting).toBe(0);
  });

  it("makes a run with no issue, or several, a group of its own that counts toward the 3", () => {
    const batch = retroBatch(
      [
        waiting("1/1", 1, "1"),
        waiting("1/2", 2, "1"),
        waiting("2/1", 3, "2"),
        waiting("3/1", 4, "3"),
        waiting("4/1", 5, "4"),
      ],
      facts({
        issuesOf: new Map([
          ["1", [4, 9]],
          ["3", [4]],
          ["4", [4]],
        ]),
      }),
    );
    expect(ids(batch)).toEqual([
      [undefined, ["1/1"]],
      [undefined, ["1/2"]],
      [undefined, ["2/1"]],
    ]);
    expect(batch.waiting).toBe(2);
  });

  it("takes nothing when nothing is waiting", () => {
    expect(retroBatch([], facts())).toEqual({
      groups: [],
      skipped: [],
      waiting: 0,
      clean: 0,
    });
  });
});

const clean = (runId: string, over: Partial<RemoteAfkRun> = {}): RemoteAfkRun =>
  ({
    ...waiting(`${runId}/1`, 10, runId),
    conclusion: "success",
    ...over,
  }) as RemoteAfkRun;

const pull = (over: Partial<PullFacts> = {}): PullFacts => ({
  number: 70,
  state: "MERGED",
  personCommits: [],
  labelled: [],
  ...over,
});

const reasonsFor = (runs: RemoteAfkRun[], known: Partial<Facts> = {}) => {
  const issuesOf = new Map(runs.map((run) => [run.runId, [7]]));
  const { groups } = retroBatch(runs, facts({ issuesOf, ...known }));
  return groups.map((group) => group.reasons);
};

const BEFORE = "2026-12-10T09:59:59Z";
const AFTER = "2026-12-10T10:30:00Z";

describe("which groups a Retro reads", () => {
  it("skips a group that matches no row", () => {
    const run = clean("1");
    const known = {
      issuesOf: new Map([["1", [7]]]),
      pullsOf: new Map([["1", [pull()]]]),
      reviewOf: new Map([["1", { requestedChanges: false }]]),
      usageOf: new Map([["1/1", { context: 90_000, cost: 1 }]]),
    };
    expect(retroBatch([run], facts(known))).toEqual({
      groups: [],
      skipped: [{ issue: 7, runs: [run] }],
      waiting: 0,
      clean: 0,
    });
  });

  it.each(["failure", "cancelled", "timed_out"])(
    "reads a run that ended in %s",
    (conclusion) => {
      expect(reasonsFor([clean("1", { conclusion })])).toEqual([
        [`implement ended in ${conclusion}`],
      ]);
    },
  );

  it("reads a rerun", () => {
    expect(reasonsFor([clean("1", { id: "1/2" })])).toEqual([
      ["implement was rerun"],
    ]);
  });

  it("reads a review that requested changes", () => {
    expect(
      reasonsFor([clean("1", { workflow: "review" })], {
        reviewOf: new Map([["1", { requestedChanges: true }]]),
      }),
    ).toEqual([["review requested changes"]]);
  });

  it("reads a PR a person committed to after the agent, not before", () => {
    const committed = (at: string) =>
      reasonsFor([clean("1")], {
        pullsOf: new Map([["1", [pull({ personCommits: [at] })]]]),
      });
    expect(committed(AFTER)).toEqual([["a person committed to PR #70"]]);
    expect(committed(BEFORE)).toEqual([]);
  });

  it("reads a PR closed unmerged", () => {
    expect(
      reasonsFor([clean("1")], {
        pullsOf: new Map([["1", [pull({ state: "CLOSED" })]]]),
      }),
    ).toEqual([["PR #70 closed unmerged"]]);
  });

  it.each(["agent:blocked", "needs-a-human"])(
    "reads an issue or PR labelled %s since its first waiting run started",
    (name) => {
      const onIssue = (at: string) =>
        reasonsFor([clean("1")], {
          labelsOf: new Map([[7, [{ name, at }]]]),
        });
      expect(onIssue(AFTER)).toEqual([[`labelled ${name}`]]);
      expect(onIssue(BEFORE)).toEqual([]);
      expect(
        reasonsFor([clean("1")], {
          pullsOf: new Map([
            ["1", [pull({ labelled: [{ name, at: AFTER }] })]],
          ]),
        }),
      ).toEqual([[`labelled ${name}`]]);
    },
  );

  it("ignores every other label", () => {
    expect(
      reasonsFor([clean("1")], {
        labelsOf: new Map([[7, [{ name: "agent:review", at: AFTER }]]]),
      }),
    ).toEqual([]);
  });

  it("reads an explore run when any of its issues got the label", () => {
    expect(
      reasonsFor([clean("1", { workflow: "explore" })], {
        issuesOf: new Map([["1", [7, 8]]]),
        labelsOf: new Map([[8, [{ name: "agent:blocked", at: AFTER }]]]),
      }),
    ).toEqual([["labelled agent:blocked"]]);
  });

  it("counts needs-a-human only once a run other than explore has started", () => {
    const explore = clean("1", { workflow: "explore" });
    const implement = clean("2", { startedAt: "2026-12-10T11:00:00Z" });
    const labelledAt = (at: string, runs: RemoteAfkRun[]) =>
      reasonsFor(runs, {
        labelsOf: new Map([[7, [{ name: "needs-a-human", at }]]]),
      });
    expect(labelledAt(AFTER, [explore])).toEqual([]);
    expect(labelledAt(AFTER, [explore, implement])).toEqual([]);
    expect(labelledAt("2026-12-10T11:30:00Z", [explore, implement])).toEqual([
      ["labelled needs-a-human"],
    ]);
  });

  it("reads a run whose context passed 150k", () => {
    const withContext = (context: number) =>
      reasonsFor([clean("1")], {
        usageOf: new Map([["1/1", { context, cost: 1 }]]),
      });
    expect(withContext(150_000)).toEqual([]);
    expect(withContext(150_100)).toEqual([["implement context 150.1k"]]);
  });

  it("reads a run that cost over twice the median of its workflow", () => {
    const runs = ["1", "2", "3", "4"].map((id) => clean(id));
    const review = clean("6", { workflow: "review" });
    const costs = (highest: number) =>
      retroBatch(
        [...runs, review],
        facts({
          usageOf: new Map([
            ["1/1", { context: 1, cost: 1 }],
            ["2/1", { context: 1, cost: 1 }],
            ["3/1", { context: 1, cost: 3 }],
            ["4/1", { context: 1, cost: highest }],
            ["6/1", { context: 1, cost: 50 }],
          ]),
        }),
      ).groups.map(({ runs, reasons }) => [runs[0].id, reasons]);
    expect(costs(4)).toEqual([]);
    expect(costs(4.01)).toEqual([
      ["4/1", ["implement cost $4.01, over twice the median $2.00"]],
    ]);
  });

  it("weighs a spec's builds with the other implement runs", () => {
    const build = clean("4", { workflow: "implement-spec" });
    expect(
      reasonsFor([clean("1"), clean("2"), build], {
        issuesOf: new Map([["4", [9]]]),
        usageOf: new Map([
          ["1/1", { context: 1, cost: 1 }],
          ["2/1", { context: 1, cost: 1 }],
          ["4/1", { context: 1, cost: 3 }],
        ]),
      }),
    ).toEqual([["implement-spec cost $3.00, over twice the median $1.00"]]);
  });

  it("reads a run whose artifact or trace didn't upload", () => {
    expect(
      reasonsFor([clean("1")], { uploadFailed: new Set(["1/1"]) }),
    ).toEqual([["implement upload failed"]]);
    const untraced = { usageOf: new Map() };
    expect(reasonsFor([clean("1")], untraced)).toEqual([
      ["implement has no trace"],
    ]);
    const older = clean("1", { readFrom: "artifact", why: "older" });
    expect(reasonsFor([older], untraced)).toEqual([]);
  });

  it("decides from the other rows when Langfuse can't be reached", () => {
    const unreachable = { usageOf: null };
    expect(reasonsFor([clean("1")], unreachable)).toEqual([]);
    expect(
      reasonsFor([clean("1", { conclusion: "failure" })], unreachable),
    ).toEqual([["implement ended in failure"]]);
  });

  it("reads the whole group when one of its runs matches, with every reason", () => {
    const runs = [
      clean("1"),
      clean("2", { workflow: "review", conclusion: "failure" }),
      clean("3", { workflow: "review", conclusion: "failure" }),
    ];
    const batch = retroBatch(
      runs,
      facts({
        issuesOf: new Map(runs.map((run) => [run.runId, [7]])),
        pullsOf: new Map(
          runs.map((run) => [run.runId, [pull({ state: "CLOSED" })]]),
        ),
      }),
    );
    expect(batch.groups).toEqual([
      {
        issue: 7,
        runs,
        reasons: ["review ended in failure", "PR #70 closed unmerged"],
      },
    ]);
  });

  it("samples one clean group in five, the same on every call", () => {
    const runs = Array.from({ length: 10 }, (_, i) => clean(`${101 + i}`));
    const batch = retroBatch(runs, facts());
    expect(
      batch.groups.map((group) => [group.runs[0].id, group.reasons]),
    ).toEqual([
      ["105/1", ["clean sample"]],
      ["110/1", ["clean sample"]],
    ]);
    expect(batch.skipped).toHaveLength(8);
    expect(
      retroBatch(runs.toReversed(), facts())
        .groups.map((g) => g.runs[0].id)
        .toSorted(),
    ).toEqual(["105/1", "110/1"]);
  });

  it("leaves a clean group waiting while its PR is open", () => {
    expect(
      retroBatch(
        [clean("1"), clean("5")],
        facts({
          pullsOf: new Map([
            ["1", [pull({ state: "OPEN" })]],
            ["5", [pull({ state: "OPEN" })]],
          ]),
        }),
      ),
    ).toEqual({ groups: [], skipped: [], waiting: 0, clean: 2 });
  });

  it("doesn't count skipped groups toward the 3, and stops at the third read", () => {
    const at = (day: number) => ({
      startedAt: `2026-12-${String(day).padStart(2, "0")}T10:00:00Z`,
    });
    const failed = { conclusion: "failure" };
    const batch = retroBatch(
      [
        clean("1", at(1)),
        clean("2", { ...at(2), ...failed }),
        clean("3", at(3)),
        clean("4", { ...at(4), ...failed }),
        clean("6", { ...at(5), ...failed }),
        clean("7", at(6)),
        clean("8", { ...at(7), ...failed }),
      ],
      facts(),
    );
    expect(batch.groups.map((group) => group.runs[0].id)).toEqual([
      "2/1",
      "4/1",
      "6/1",
    ]);
    expect(batch.skipped.map((group) => group.runs[0].id)).toEqual([
      "1/1",
      "3/1",
    ]);
    expect(batch).toMatchObject({ waiting: 1, clean: 1 });
  });
});

describe("summarizeBatch", () => {
  const run = clean("5");

  it("prints each group with why it is read, what was skipped, and what waits", () => {
    expect(
      summarizeBatch({
        groups: [
          {
            issue: 40,
            runs: [run],
            reasons: ["review requested changes", "PR #70 closed unmerged"],
          },
          { runs: [run], reasons: ["clean sample"] },
        ],
        skipped: [
          { issue: 41, runs: [clean("6"), clean("7", { workflow: "review" })] },
          { runs: [clean("8")] },
        ],
        waiting: 3,
        clean: 2,
      }),
    ).toEqual([
      "This Retro reads 2 Remote AFK run(s), oldest issue first:",
      "Issue #40, read because: review requested changes; PR #70 closed unmerged",
      summarizeRun(run),
      "No single issue, a group of its own, read because: clean sample",
      summarizeRun(run),
      "Skipped as clean, 3 run(s):",
      "Issue #41: 6/1 implement, 7/1 review",
      "No single issue: 8/1 implement, Run 8/1",
      "3 more waiting for the next Retro, and 2 clean so far.",
    ]);
  });

  it("says so when nothing needs reading", () => {
    expect(
      summarizeBatch({
        groups: [],
        skipped: [{ issue: 41, runs: [run] }],
        waiting: 0,
        clean: 4,
      }),
    ).toEqual([
      "No Remote AFK run needs reading. 5 clean so far, left for the next Retro to skip.",
    ]);
  });
});

describe("countLines", () => {
  const failing = (count: number) =>
    Array.from({ length: count }, (_, i) => waiting(`${i + 1}/1`, i + 1));

  it("counts every run a Retro would read, not only the next batch, and the clean ones beside it", () => {
    expect(countLines([...failing(5), clean("101")], facts())).toEqual([
      "5 Remote AFK runs waiting for a Retro, 1 clean.",
    ]);
  });

  it("calls for a Retro at 6", () => {
    expect(countLines(failing(6), facts())).toEqual([
      "6 Remote AFK runs waiting for a Retro, 0 clean.",
      "Start a Retro",
    ]);
  });
});
