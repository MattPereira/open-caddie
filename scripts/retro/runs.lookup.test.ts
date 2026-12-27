import { describe, expect, it } from "vitest";

import { type ListedRun, listAgentRuns, listRuns, runsToCheck } from "./runs";
import { tracedSteps, workflowRun } from "./runs.fixtures";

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
    expect(calls).toEqual([expect.stringContaining(`${runPath("5", 1)}/jobs`)]);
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

type Suite = { steps: string[]; cutShort?: boolean } | null;

const suiteNode = (id: string, { steps, cutShort }: NonNullable<Suite>) => ({
  id,
  checkRuns: {
    pageInfo: { hasNextPage: cutShort ?? false },
    nodes: [
      { steps: { pageInfo: { hasNextPage: false }, nodes: [] } },
      {
        steps: {
          pageInfo: { hasNextPage: false },
          nodes: steps.map((name) => ({ name })),
        },
      },
    ],
  },
});

const noAgentSteps = ["Find the issue"];

const fakeGh = ({
  artifacts = [],
  suites = {},
  stepsOf = {},
}: {
  artifacts?: { runId: string; name: string }[];
  suites?: Record<string, Suite>;
  stepsOf?: Record<string, string[]>;
}) => {
  const lookedUp: string[] = [];
  const suitesPerCall: number[] = [];
  const gh = async ([, ...args]: string[]) => {
    const call = args.join(" ");
    if (call.includes("/actions/artifacts")) {
      return artifacts.map((each) => `${JSON.stringify(each)}\n`).join("");
    }
    if (args[0] === "graphql") {
      const ids = args.flatMap((arg) => /^ids\[\]=(.*)$/.exec(arg)?.[1] ?? []);
      suitesPerCall.push(ids.length);
      const nodes = ids.map((id) => {
        const suite = suites[id.replace("suite-", "")];
        return suite === null
          ? null
          : suiteNode(id, suite ?? { steps: noAgentSteps });
      });
      return JSON.stringify({ data: { nodes } });
    }
    const [, id, n] = /\/runs\/(\d+)\/attempts\/(\d+)/.exec(call) ?? [];
    if (args[0] === runPath(id, Number(n))) {
      return '{"startedAt":"2026-12-16T10:00:00Z","conclusion":"success"}\n';
    }
    lookedUp.push(`${id}/${n}`);
    return (stepsOf[`${id}/${n}`] ?? noAgentSteps)
      .map((name) => `${name}\n`)
      .join("");
  };
  return { gh, lookedUp, suitesPerCall };
};

const idsOf = (runs: ListedRun[]) =>
  runs.map(({ workflowRun, n }) => `${workflowRun.id}/${n}`);

describe("listAgentRuns", () => {
  it("looks up only runs with an artifact, by its new or old name", async () => {
    const { gh, lookedUp } = fakeGh({
      artifacts: [
        { runId: "5", name: "remote-afk-run.implement.implement.1" },
        { runId: "4", name: "explore-batch" },
        { runId: "3", name: "remote-agent-run.review.review.1" },
      ],
      stepsOf: { "5/1": tracedSteps, "3/1": tracedSteps },
    });
    const toCheck = runsToCheck(
      ["6", "5", "4", "3"].map((id) => workflowRun(id)),
      [],
    );
    const { listed, withoutArtifact } = await listAgentRuns(toCheck, gh);
    expect(lookedUp).toEqual(["5/1", "3/1"]);
    expect(idsOf(listed)).toEqual(["5/1", "3/1"]);
    expect(withoutArtifact).toEqual([]);
  });

  it("keeps a run whose upload failed, though GitHub calls the run and its steps successful", async () => {
    const { gh, lookedUp } = fakeGh({
      artifacts: [{ runId: "5", name: "remote-afk-run.implement.implement.1" }],
      suites: { "4": { steps: tracedSteps } },
      stepsOf: { "5/1": tracedSteps, "4/1": tracedSteps },
    });
    const toCheck = runsToCheck(
      ["6", "5", "4"].map((id) => workflowRun(id)),
      [],
    );
    const { listed, withoutArtifact } = await listAgentRuns(toCheck, gh);
    expect(lookedUp).toEqual(["5/1", "4/1"]);
    expect(idsOf(listed)).toEqual(["5/1", "4/1"]);
    expect(idsOf(withoutArtifact)).toEqual(["4/1"]);
  });

  it("matches each run of a re-run workflow to its own artifact", async () => {
    const { gh } = fakeGh({
      artifacts: [
        { runId: "5", name: "remote-afk-run.implement.implement.1" },
        { runId: "4", name: "remote-afk-run.implement.implement.2" },
      ],
      suites: { "5": { steps: tracedSteps }, "4": { steps: tracedSteps } },
      stepsOf: { "5/1": tracedSteps, "5/2": tracedSteps, "4/2": tracedSteps },
    });
    const toCheck = runsToCheck([workflowRun("5", 2), workflowRun("4", 2)], []);
    const { withoutArtifact } = await listAgentRuns(toCheck, gh);
    expect(idsOf(withoutArtifact)).toEqual(["5/2"]);
  });

  it("looks up a run whose steps GitHub returned only in part, or not at all", async () => {
    const { gh, lookedUp } = fakeGh({
      suites: { "5": { steps: noAgentSteps, cutShort: true }, "4": null },
    });
    const toCheck = runsToCheck(
      ["6", "5", "4"].map((id) => workflowRun(id)),
      [],
    );
    await listAgentRuns(toCheck, gh);
    expect(lookedUp).toEqual(["5/1", "4/1"]);
  });

  it("asks about runs without an artifact 25 at a time", async () => {
    const { gh, lookedUp, suitesPerCall } = fakeGh({});
    const ids = Array.from({ length: 60 }, (_, i) => `${i + 1}`);
    await listAgentRuns(
      runsToCheck(
        ids.map((id) => workflowRun(id)),
        [],
      ),
      gh,
    );
    expect(suitesPerCall).toEqual([25, 25, 10]);
    expect(lookedUp).toEqual([]);
  });
});
