import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, onTestFinished } from "vitest";

import {
  type ListedRun,
  type WorkflowRun,
  type RemoteAfkRun,
  expiryWarnings,
  issuesByRunId,
  listRuns,
  listedSince,
  parseRunsArgs,
  readRetroPages,
  retroBatch,
  retroedRuns,
  retrosDir,
  runsToCheck,
  runsToRetro,
  summarizeBatch,
  summarizeRun,
} from "./runs";

const now = new Date("2026-12-17T12:00:00Z");
const repoUrl = "https://github.com/MattPereira/open-caddie";

const retroPage = (...runs: string[]) =>
  [
    "---",
    "date: 2026-12-01",
    runs.length ? "runs:" : "runs: []",
    ...runs.map((run) => `  - ${run}`),
    "---",
    "",
    "# Retro 2026-12-01",
    "",
    "- 5/1 is mentioned here but not in the front matter",
  ].join("\n");

describe("retroedRuns", () => {
  it("reads the runs a page's front matter lists", () => {
    expect(retroedRuns(retroPage("2/1", "3/2"))).toEqual(["2/1", "3/2"]);
  });

  it("reads an empty run list, or no front matter, as none", () => {
    expect(retroedRuns(retroPage())).toEqual([]);
    expect(retroedRuns("# Notes\n\n- 5/1\n")).toEqual([]);
  });

  it("reads quoted runs and inline lists", () => {
    expect(retroedRuns(retroPage('"6/1"'))).toEqual(["6/1"]);
    expect(retroedRuns("---\nruns: [5/1, '4/1']\n---\n")).toEqual([
      "5/1",
      "4/1",
    ]);
  });

  it("stops at the next key", () => {
    expect(
      retroedRuns("---\nruns:\n  - 5/1\nissues:\n  - 7/1\n---\n"),
    ).toEqual(["5/1"]);
  });
});

const workflowRun = (id: string, runCount = 1): WorkflowRun => ({
  id,
  workflow: "implement",
  title: `Issue ${id}`,
  runCount,
  latestRun: { startedAt: "2026-12-16T10:00:00Z", conclusion: "success" },
});

describe("runsToCheck", () => {
  it("takes every run of a workflow run that no Retro page lists", () => {
    expect(
      runsToCheck(
        [workflowRun("5", 2), workflowRun("4"), workflowRun("3")],
        [retroPage("5/1"), retroPage("3/1")],
      ).map(({ workflowRun, n }) => `${workflowRun.id}/${n}`),
    ).toEqual(["5/2", "4/1"]);
  });
});

const tracedSteps = [
  "Run the agent",
  "Upload the Remote AFK run",
  "Trace the Remote AFK run in Langfuse",
];

const listed = (
  id: string,
  startedAt: string,
  stepNames = tracedSteps,
  n = 1,
): ListedRun => ({
  workflowRun: workflowRun(id),
  n,
  startedAt,
  conclusion: "success",
  stepNames,
});

describe("runsToRetro", () => {
  it("reads a traced run from Langfuse, newest first", () => {
    expect(
      runsToRetro(
        [
          listed("4", "2026-12-15T10:00:00Z"),
          listed("5", "2026-12-16T10:00:00Z", tracedSteps, 2),
        ],
        repoUrl,
        now,
      ),
    ).toEqual([
      {
        runId: "5",
        id: "5/2",
        workflow: "implement",
        title: "Issue 5",
        startedAt: "2026-12-16T10:00:00Z",
        conclusion: "success",
        url: `${repoUrl}/actions/runs/5/attempts/2`,
        readFrom: "langfuse",
      },
      expect.objectContaining({ id: "4/1", readFrom: "langfuse" }),
    ]);
  });

  it("reads a run from before tracing shipped from its artifact", () => {
    expect(
      runsToRetro(
        [
          listed("3", "2026-12-10T10:00:00Z", [
            "Upload the Remote Agent Run",
          ]),
        ],
        repoUrl,
        now,
      ),
    ).toEqual([
      expect.objectContaining({
        readFrom: "artifact",
        why: "ran before tracing shipped",
      }),
    ]);
  });

  it("knows the trace step by its old name too", () => {
    expect(
      runsToRetro(
        [
          listed("3", "2026-12-15T10:00:00Z", [
            "Upload the Remote Agent Run",
            "Trace the Remote Agent Run in Langfuse",
          ]),
        ],
        repoUrl,
        now,
      )[0].readFrom,
    ).toBe("langfuse");
  });

  it("reads a run older than Langfuse's 30 days from its artifact", () => {
    expect(
      runsToRetro(
        [
          listed("2", "2026-11-17T11:59:59Z"),
          listed("1", "2026-11-17T12:00:00Z"),
        ],
        repoUrl,
        now,
      ),
    ).toEqual([
      expect.objectContaining({ id: "1/1", readFrom: "langfuse" }),
      expect.objectContaining({
        id: "2/1",
        readFrom: "artifact",
        why: "older than Langfuse's 30 days",
      }),
    ]);
  });

  it("leaves out a run in which no agent ran", () => {
    expect(
      runsToRetro(
        [listed("6", "2026-12-16T10:00:00Z", ["Set up job", "Claim"])],
        repoUrl,
        now,
      ),
    ).toEqual([]);
  });
});

const runPath = (id: string, n: number) =>
  `repos/{owner}/{repo}/actions/runs/${id}/attempts/${n}`;

describe("listRuns", () => {
  it("makes only the jobs call for a workflow run that ran once", async () => {
    const calls: string[] = [];
    const gh = async (args: string[]) => {
      calls.push(args.join(" "));
      return "Run the agent\nUpload the Remote AFK run\n";
    };
    expect(
      await listRuns([{ workflowRun: workflowRun("5"), n: 1 }], gh),
    ).toEqual([
      {
        workflowRun: workflowRun("5"),
        n: 1,
        startedAt: "2026-12-16T10:00:00Z",
        conclusion: "success",
        stepNames: ["Run the agent", "Upload the Remote AFK run"],
      },
    ]);
    expect(calls).toEqual([
      expect.stringContaining(`${runPath("5", 1)}/jobs`),
    ]);
  });

  it("gives each run of a re-run workflow its own start time and conclusion", async () => {
    const rerun = workflowRun("5", 2);
    const gh = async ([, ...args]: string[]) => {
      if (args[0] === runPath("5", 1)) {
        return '{"startedAt":"2026-12-14T10:00:00Z","conclusion":"failure"}\n';
      }
      if (args[0] === runPath("5", 2)) {
        return '{"startedAt":"2026-12-15T10:00:00Z","conclusion":"cancelled"}\n';
      }
      return "Run the agent\n";
    };
    expect(
      await listRuns(
        [
          { workflowRun: rerun, n: 1 },
          { workflowRun: rerun, n: 2 },
        ],
        gh,
      ),
    ).toEqual([
      expect.objectContaining({
        n: 1,
        startedAt: "2026-12-14T10:00:00Z",
        conclusion: "failure",
      }),
      expect.objectContaining({
        n: 2,
        startedAt: "2026-12-15T10:00:00Z",
        conclusion: "cancelled",
      }),
    ]);
  });
});

describe("listRuns, many at once", () => {
  const runIds = Array.from({ length: 20 }, (_, i) => `${i + 1}`);
  const toCheck = runIds.map((id) => ({ workflowRun: workflowRun(id), n: 1 }));
  const runIdIn = (args: string[]) =>
    /\/runs\/(\d+)\//.exec(args.join(" "))?.[1] ?? "";
  const tick = () => new Promise((resolve) => setImmediate(resolve));

  it("looks up at most 8 at once, and keeps their order", async () => {
    const waiting: { id: string; finish: () => void }[] = [];
    const gh = (args: string[]) =>
      new Promise<string>((resolve) => {
        const id = runIdIn(args);
        waiting.push({ id, finish: () => resolve(`Step of ${id}\n`) });
      });
    const listing = listRuns(toCheck, gh);
    const inFlight: number[] = [];
    await tick();
    while (waiting.length > 0) {
      inFlight.push(waiting.length);
      waiting.pop()?.finish();
      await tick();
    }
    expect(Math.max(...inFlight)).toBe(8);
    const runs = await listing;
    expect(runs.map((run) => run.workflowRun.id)).toEqual(runIds);
    expect(runs.map((run) => run.stepNames)).toEqual(
      runIds.map((id) => [`Step of ${id}`]),
    );
  });

  it("stops at a failed gh call with its error, and starts no new lookups", async () => {
    const started: string[] = [];
    const gh = async (args: string[]) => {
      const id = runIdIn(args);
      started.push(id);
      await tick();
      if (id === "3") throw new Error("gh api failed:\nHTTP 502");
      await tick();
      return "Run the agent\n";
    };
    await expect(listRuns(toCheck, gh)).rejects.toThrow(
      "gh api failed:\nHTTP 502",
    );
    for (let i = 0; i < 50; i++) await tick();
    expect(started).toEqual(runIds.slice(0, 8));
  });
});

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
      /\n {2}read from artifact \(ran before tracing shipped\): pull\.ts 5$/,
    );
  });
});

describe("listedSince", () => {
  it("goes back as far as artifacts are kept", () => {
    expect(listedSince(now)).toBe("2026-09-18");
  });
});

describe("retrosDir", () => {
  it("is the Remote AFK Retros folder of the home repo's wiki", () => {
    expect(retrosDir("/home/m")).toBe(
      "/home/m/Code/home/wiki/solo/open-caddie/retros/remote-afk",
    );
  });
});

describe("readRetroPages", () => {
  const tempDir = () => {
    const dir = mkdtempSync(join(tmpdir(), "retros-"));
    onTestFinished(() => rmSync(dir, { recursive: true }));
    return dir;
  };

  it("reads every markdown page in the folder", () => {
    const dir = tempDir();
    writeFileSync(join(dir, "2026-12-09.md"), "first");
    writeFileSync(join(dir, "2026-12-11.md"), "second");
    writeFileSync(join(dir, ".gitkeep"), "");
    expect(readRetroPages(dir)).toEqual(["first", "second"]);
  });

  it("refuses a missing folder rather than treating every run as new", () => {
    const missing = join(tempDir(), "retros");
    expect(() => readRetroPages(missing)).toThrow(
      `No Retro pages at ${missing}`,
    );
  });
});

describe("expiryWarnings", () => {
  it("warns about a run whose artifact expires within 14 days", () => {
    expect(
      expiryWarnings(
        runsToRetro(
          [
            listed("2", "2026-10-02T12:00:00Z"),
            listed("1", "2026-10-02T12:00:01Z"),
          ],
          repoUrl,
          now,
        ),
        now,
      ),
    ).toEqual([
      "2/1 (implement) started 2026-10-02T12:00:00Z: its artifact expires 90 days after. Retro it before then.",
    ]);
  });
});

const runLink = (text: string, runId: string) =>
  `[${text}](${repoUrl}/actions/runs/${runId}/attempts/1)`;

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

const waiting = (id: string, day: number, runId = id): RemoteAfkRun => ({
  runId,
  id,
  workflow: "implement",
  title: `Run ${id}`,
  startedAt: `2026-12-${String(day).padStart(2, "0")}T10:00:00Z`,
  conclusion: "success",
  url: `${repoUrl}/actions/runs/${runId}/attempts/1`,
  readFrom: "langfuse",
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
      new Map(runs.map((run) => [run.runId, [issueOf(Number(run.runId))]])),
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
      new Map([
        ["1", [7]],
        ["2", [8]],
        ["3", [9]],
        ["4", [10]],
        ["5", [7]],
      ]),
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
      new Map([
        ["5", [40]],
        ["6", [41]],
      ]),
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
      new Map([
        ["1", [4, 9]],
        ["3", [4]],
        ["4", [4]],
      ]),
    );
    expect(ids(batch)).toEqual([
      [undefined, ["1/1"]],
      [undefined, ["1/2"]],
      [undefined, ["2/1"]],
    ]);
    expect(batch.waiting).toBe(2);
  });

  it("takes nothing when nothing is waiting", () => {
    expect(retroBatch([], new Map())).toEqual({ groups: [], waiting: 0 });
  });
});

describe("summarizeBatch", () => {
  it("prints the batch by issue, then how many runs wait", () => {
    const [run] = runsToRetro(
      [listed("5", "2026-12-16T10:00:00Z")],
      repoUrl,
      now,
    );
    expect(
      summarizeBatch({
        groups: [{ issue: 40, runs: [run] }, { runs: [run] }],
        waiting: 3,
      }),
    ).toEqual([
      "This Retro covers 2 Remote AFK run(s), oldest issue first:",
      "Issue #40:",
      summarizeRun(run),
      "No single issue, a group of its own:",
      summarizeRun(run),
      "3 more waiting for the next Retro.",
    ]);
  });

  it("says when no run is left over", () => {
    expect(summarizeBatch({ groups: [], waiting: 0 }).at(-1)).toBe(
      "No more runs waiting.",
    );
  });
});

describe("parseRunsArgs", () => {
  it("reads --count", () => {
    expect(parseRunsArgs([])).toEqual({ count: false });
    expect(parseRunsArgs(["--count"])).toEqual({ count: true });
  });

  it("rejects anything else", () => {
    expect(() => parseRunsArgs(["--all"])).toThrow(/--count, not --all/);
  });
});
