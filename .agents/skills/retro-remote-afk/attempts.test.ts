import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, onTestFinished } from "vitest";

import {
  type ListedAttempt,
  type WorkflowRun,
  attemptSummary,
  attemptsToCheck,
  expiryWarnings,
  listedSince,
  readRetroPages,
  retroedRunAttempts,
  retrosDir,
  runAttempts,
} from "./attempts";

const now = new Date("2026-12-17T12:00:00Z");
const repoUrl = "https://github.com/MattPereira/open-caddie";

const retroPage = (...runAttempts: string[]) =>
  [
    "---",
    "date: 2026-12-01",
    runAttempts.length ? "runs:" : "runs: []",
    ...runAttempts.map((runAttempt) => `  - ${runAttempt}`),
    "---",
    "",
    "# Retro 2026-12-01",
    "",
    "- 5/1 is mentioned here but not in the front matter",
  ].join("\n");

describe("retroedRunAttempts", () => {
  it("reads the run attempts a page's front matter lists", () => {
    expect(retroedRunAttempts(retroPage("2/1", "3/2"))).toEqual(["2/1", "3/2"]);
  });

  it("reads an empty run list, or no front matter, as none", () => {
    expect(retroedRunAttempts(retroPage())).toEqual([]);
    expect(retroedRunAttempts("# Notes\n\n- 5/1\n")).toEqual([]);
  });

  it("reads quoted run attempts and inline lists", () => {
    expect(retroedRunAttempts(retroPage('"6/1"'))).toEqual(["6/1"]);
    expect(retroedRunAttempts("---\nruns: [5/1, '4/1']\n---\n")).toEqual([
      "5/1",
      "4/1",
    ]);
  });

  it("stops at the next key", () => {
    expect(
      retroedRunAttempts("---\nruns:\n  - 5/1\nissues:\n  - 7/1\n---\n"),
    ).toEqual(["5/1"]);
  });
});

const run = (id: string, attempts = 1): WorkflowRun => ({
  id,
  workflow: "implement",
  title: `Issue ${id}`,
  attempts,
});

describe("attemptsToCheck", () => {
  it("takes every attempt of a run that no Retro page lists", () => {
    expect(
      attemptsToCheck(
        [run("5", 2), run("4"), run("3")],
        [retroPage("5/1"), retroPage("3/1")],
      ).map(({ run, attempt }) => `${run.id}/${attempt}`),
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
  attempt = 1,
): ListedAttempt => ({
  run: run(id),
  attempt,
  startedAt,
  conclusion: "success",
  stepNames,
});

describe("runAttempts", () => {
  it("reads a traced attempt from Langfuse, newest first", () => {
    expect(
      runAttempts(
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
        runAttempt: "5/2",
        workflow: "implement",
        title: "Issue 5",
        startedAt: "2026-12-16T10:00:00Z",
        conclusion: "success",
        url: `${repoUrl}/actions/runs/5/attempts/2`,
        readFrom: "langfuse",
      },
      expect.objectContaining({ runAttempt: "4/1", readFrom: "langfuse" }),
    ]);
  });

  it("reads an attempt from before tracing shipped from its artifact", () => {
    expect(
      runAttempts(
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
      runAttempts(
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

  it("reads an attempt older than Langfuse's 30 days from its artifact", () => {
    expect(
      runAttempts(
        [
          listed("2", "2026-11-17T11:59:59Z"),
          listed("1", "2026-11-17T12:00:00Z"),
        ],
        repoUrl,
        now,
      ),
    ).toEqual([
      expect.objectContaining({ runAttempt: "1/1", readFrom: "langfuse" }),
      expect.objectContaining({
        runAttempt: "2/1",
        readFrom: "artifact",
        why: "older than Langfuse's 30 days",
      }),
    ]);
  });

  it("leaves out an attempt in which no agent ran", () => {
    expect(
      runAttempts(
        [listed("6", "2026-12-16T10:00:00Z", ["Set up job", "Claim"])],
        repoUrl,
        now,
      ),
    ).toEqual([]);
  });
});

describe("attemptSummary", () => {
  it("says where to read a traced attempt", () => {
    const [attempt] = runAttempts(
      [listed("5", "2026-12-16T10:00:00Z")],
      repoUrl,
      now,
    );
    expect(attemptSummary(attempt)).toBe(
      `5/1 implement, Issue 5: success, 2026-12-16T10:00:00Z. ${repoUrl}/actions/runs/5/attempts/1\n  read from Langfuse, tag run:5/1`,
    );
  });

  it("names the pull for an attempt read from its artifact", () => {
    const [attempt] = runAttempts(
      [listed("5", "2026-12-10T10:00:00Z", ["Upload the Remote AFK run"], 2)],
      repoUrl,
      now,
    );
    expect(attemptSummary(attempt)).toMatch(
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
  it("warns about an attempt whose artifact expires within 14 days", () => {
    expect(
      expiryWarnings(
        runAttempts(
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
