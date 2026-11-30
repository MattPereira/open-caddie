import { describe, expect, it } from "vitest";

import {
  type AgentRunArtifact,
  type AgentRunManifest,
  parseAgentRunsArgs,
  parseArtifactName,
  parseSince,
  retroPrompt,
  selectRunIds,
} from "./agent-runs";

const now = new Date("2026-11-29T12:00:00Z");

describe("parseSince", () => {
  it("reads hours, days and weeks back from now", () => {
    expect(parseSince("12h", now)).toEqual(new Date("2026-11-29T00:00:00Z"));
    expect(parseSince("7d", now)).toEqual(new Date("2026-11-22T12:00:00Z"));
    expect(parseSince("2w", now)).toEqual(new Date("2026-11-15T12:00:00Z"));
  });

  it("reads a date", () => {
    expect(parseSince("2026-11-01", now)).toEqual(new Date("2026-11-01"));
  });

  it("rejects anything else", () => {
    expect(() => parseSince("lately", now)).toThrow(/--since/);
    expect(() => parseSince("x7d", now)).toThrow(/--since/);
    expect(() => parseSince("7dx", now)).toThrow(/--since/);
  });
});

describe("parseAgentRunsArgs", () => {
  it("defaults to the last 10 runs of every workflow, then a retro", () => {
    expect(parseAgentRunsArgs([], now)).toEqual({
      runIds: [],
      last: 10,
      since: undefined,
      workflows: [],
      prompt: undefined,
      pullOnly: false,
    });
  });

  it("reads every option", () => {
    expect(
      parseAgentRunsArgs(
        [
          "--last",
          "3",
          "--since",
          "1d",
          "--workflow",
          "explore",
          "--workflow",
          "review",
          "--prompt",
          "Why did review miss the N+1?",
          "--pull-only",
        ],
        now,
      ),
    ).toEqual({
      runIds: [],
      last: 3,
      since: new Date("2026-11-28T12:00:00Z"),
      workflows: ["explore", "review"],
      prompt: "Why did review miss the N+1?",
      pullOnly: true,
    });
  });

  it("takes run ids as positionals", () => {
    expect(
      parseAgentRunsArgs(["46075484519", "46075484520"], now).runIds,
    ).toEqual(["46075484519", "46075484520"]);
  });

  it("rejects a bad --last or run id", () => {
    expect(() => parseAgentRunsArgs(["--last", "0"], now)).toThrow(/--last/);
    expect(() => parseAgentRunsArgs(["--last", "x"], now)).toThrow(/--last/);
    expect(() => parseAgentRunsArgs(["abc"], now)).toThrow(/run id/);
    expect(() => parseAgentRunsArgs(["x123"], now)).toThrow(/run id/);
    expect(() => parseAgentRunsArgs(["123x"], now)).toThrow(/run id/);
  });

  it("accepts --last 1", () => {
    expect(parseAgentRunsArgs(["--last", "1"], now).last).toBe(1);
  });
});

describe("parseArtifactName", () => {
  it("reads the workflow and job, hyphens and all", () => {
    expect(parseArtifactName("agent-run.implement-spec.decompose.2")).toEqual({
      workflow: "implement-spec",
      job: "decompose",
    });
  });

  it("ignores other artifacts", () => {
    expect(parseArtifactName("explore-evidence")).toBeUndefined();
    expect(parseArtifactName("agent-run.review.review")).toBeUndefined();
    expect(parseArtifactName("old-agent-run.review.review.1")).toBeUndefined();
    expect(parseArtifactName("agent-run.review.review.1.zip")).toBeUndefined();
  });

  it("reads attempts past 9", () => {
    expect(parseArtifactName("agent-run.review.review.12")?.job).toBe("review");
  });
});

const artifact = (
  runId: string,
  workflow: string,
  createdAt: string,
): AgentRunArtifact => ({
  name: `agent-run.${workflow}.${workflow}.1`,
  runId,
  workflow,
  job: workflow,
  createdAt,
});

describe("selectRunIds", () => {
  const artifacts = [
    artifact("5", "review", "2026-11-29T10:00:00Z"),
    artifact("4", "implement", "2026-11-28T10:00:00Z"),
    artifact("4", "implement", "2026-11-28T09:00:00Z"),
    artifact("3", "explore", "2026-11-25T10:00:00Z"),
    artifact("2", "review", "2026-11-20T10:00:00Z"),
  ];
  const options = parseAgentRunsArgs([], now);

  it("takes the newest runs, once each, up to --last", () => {
    expect(selectRunIds(artifacts, { ...options, last: 3 })).toEqual([
      "5",
      "4",
      "3",
    ]);
  });

  it("filters by workflow and --since", () => {
    expect(
      selectRunIds(artifacts, { ...options, workflows: ["review"] }),
    ).toEqual(["5", "2"]);
    expect(
      selectRunIds(artifacts, {
        ...options,
        since: new Date("2026-11-26T00:00:00Z"),
      }),
    ).toEqual(["5", "4"]);
    expect(
      selectRunIds(artifacts, {
        ...options,
        since: new Date("2026-11-29T10:00:00Z"),
      }),
    ).toEqual(["5"]);
  });

  it("uses explicit run ids as given", () => {
    expect(selectRunIds(artifacts, { ...options, runIds: ["9"] })).toEqual([
      "9",
    ]);
  });
});

describe("retroPrompt", () => {
  const manifest: AgentRunManifest = {
    workflow: "Agent — Implement A Ticket",
    job: "implement",
    runId: "4",
    attempt: 1,
    runUrl: "https://github.com/o/r/actions/runs/4",
    subject: "issue 176",
    status: "failure",
    finishedAt: "2026-11-28T10:00:00Z",
    sessions: ["abc"],
  };
  const runs = [
    { dir: ".agent-runs/4/agent-run.implement.implement.1", manifest },
  ];

  it("opens with /retro across the batch, then lists each run", () => {
    const prompt = retroPrompt(runs);
    expect(prompt).toMatch(
      /^\/mattpocock-skills:retro Retro these 1 Agent Runs/,
    );
    expect(prompt).toContain("how many runs show it");
    expect(prompt).toContain("sessions/<project>/<session-id>.jsonl");
    expect(prompt).toContain(
      "- Agent — Implement A Ticket / implement, issue 176: failure, 2026-11-28T10:00:00Z. https://github.com/o/r/actions/runs/4 → .agent-runs/4/agent-run.implement.implement.1",
    );
  });

  it("swaps the opening for a custom prompt and keeps the listing", () => {
    const prompt = retroPrompt(
      runs,
      "Find every time an agent restarted the dev server.",
    );
    expect(prompt).toMatch(
      /^Find every time an agent restarted the dev server\.\n/,
    );
    expect(prompt).not.toContain("/mattpocock-skills:retro");
    expect(prompt).toContain(".agent-runs/4/agent-run.implement.implement.1");
  });
});
