import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, onTestFinished } from "vitest";

import {
  type ListedRun,
  type WorkflowRun,
  expiryWarnings,
  listedSince,
  readRetroPages,
  retroedRuns,
  retrosDir,
  runsToCheck,
  runsToRetro,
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
        run: "5/2",
        workflow: "implement",
        title: "Issue 5",
        startedAt: "2026-12-16T10:00:00Z",
        conclusion: "success",
        url: `${repoUrl}/actions/runs/5/attempts/2`,
        readFrom: "langfuse",
      },
      expect.objectContaining({ run: "4/1", readFrom: "langfuse" }),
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
      expect.objectContaining({ run: "1/1", readFrom: "langfuse" }),
      expect.objectContaining({
        run: "2/1",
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
