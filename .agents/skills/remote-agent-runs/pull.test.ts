import { describe, expect, it } from "vitest";

import {
  type RemoteAgentRunArtifact,
  type RemoteAgentRunManifest,
  ageIdentityPath,
  runSummary,
  timeline,
  artifactsToDownload,
  parseRemoteAgentRunsArgs,
  parseArtifactName,
  parseSince,
  selectRunIds,
} from "./pull";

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

describe("parseRemoteAgentRunsArgs", () => {
  it("defaults to the last 10 runs of every workflow", () => {
    expect(parseRemoteAgentRunsArgs([], now)).toEqual({
      runIds: [],
      last: 10,
      since: undefined,
      workflows: [],
    });
  });

  it("reads every option", () => {
    expect(
      parseRemoteAgentRunsArgs(
        [
          "--last",
          "3",
          "--since",
          "1d",
          "--workflow",
          "explore",
          "--workflow",
          "review",
        ],
        now,
      ),
    ).toEqual({
      runIds: [],
      last: 3,
      since: new Date("2026-11-28T12:00:00Z"),
      workflows: ["explore", "review"],
    });
  });

  it("takes run ids as positionals", () => {
    expect(
      parseRemoteAgentRunsArgs(["46075484519", "46075484520"], now).runIds,
    ).toEqual(["46075484519", "46075484520"]);
  });

  it("rejects a bad --last or run id", () => {
    expect(() => parseRemoteAgentRunsArgs(["--last", "0"], now)).toThrow(
      /--last/,
    );
    expect(() => parseRemoteAgentRunsArgs(["--last", "x"], now)).toThrow(
      /--last/,
    );
    expect(() => parseRemoteAgentRunsArgs(["abc"], now)).toThrow(/run id/);
    expect(() => parseRemoteAgentRunsArgs(["x123"], now)).toThrow(/run id/);
    expect(() => parseRemoteAgentRunsArgs(["123x"], now)).toThrow(/run id/);
  });

  it("accepts --last 1", () => {
    expect(parseRemoteAgentRunsArgs(["--last", "1"], now).last).toBe(1);
  });
});

describe("parseArtifactName", () => {
  it("reads the workflow and job, hyphens and all", () => {
    expect(
      parseArtifactName("remote-agent-run.implement-spec.decompose.2"),
    ).toEqual({
      workflow: "implement-spec",
      job: "decompose",
    });
  });

  it("ignores other artifacts", () => {
    expect(parseArtifactName("explore-evidence")).toBeUndefined();
    expect(parseArtifactName("remote-agent-run.review.review")).toBeUndefined();
    expect(
      parseArtifactName("old-remote-agent-run.review.review.1"),
    ).toBeUndefined();
    expect(
      parseArtifactName("remote-agent-run.review.review.1.zip"),
    ).toBeUndefined();
  });

  it("reads attempts past 9", () => {
    expect(parseArtifactName("remote-agent-run.review.review.12")?.job).toBe(
      "review",
    );
  });
});

const artifact = (
  runId: string,
  workflow: string,
  createdAt: string,
): RemoteAgentRunArtifact => ({
  name: `remote-agent-run.${workflow}.${workflow}.1`,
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
  const options = parseRemoteAgentRunsArgs([], now);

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

describe("ageIdentityPath", () => {
  it("defaults to the key under ~/.config/age", () => {
    expect(ageIdentityPath({}, "/home/me")).toBe(
      "/home/me/.config/age/remote-agent-runs.txt",
    );
  });

  it("takes REMOTE_AGENT_RUNS_AGE_KEY over the default", () => {
    expect(
      ageIdentityPath({ REMOTE_AGENT_RUNS_AGE_KEY: "/keys/k.txt" }, "/home/me"),
    ).toBe("/keys/k.txt");
  });

  it("ignores an empty REMOTE_AGENT_RUNS_AGE_KEY", () => {
    expect(ageIdentityPath({ REMOTE_AGENT_RUNS_AGE_KEY: "" }, "/home/me")).toBe(
      "/home/me/.config/age/remote-agent-runs.txt",
    );
  });
});

describe("artifactsToDownload", () => {
  const names = [
    "remote-agent-run.review.review.1",
    "remote-agent-run.review.review.2",
    "explore-evidence",
  ];

  it("fetches each Remote Agent Run artifact with no manifest.json yet", () => {
    expect(
      artifactsToDownload(
        names,
        (name) => name === "remote-agent-run.review.review.1",
      ),
    ).toEqual(["remote-agent-run.review.review.2"]);
  });

  it("fetches nothing once every artifact has its manifest", () => {
    expect(artifactsToDownload(names, () => true)).toEqual([]);
  });
});

describe("runSummary", () => {
  it("gives the run's dir, then workflow, job, subject, status, finish and URL", () => {
    const manifest: RemoteAgentRunManifest = {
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
    expect(
      runSummary(
        ".remote-agent-runs/4/remote-agent-run.implement.implement.1",
        manifest,
      ),
    ).toBe(
      ".remote-agent-runs/4/remote-agent-run.implement.implement.1\n  Agent — Implement A Ticket / implement, issue 176: failure, 2026-11-28T10:00:00Z. https://github.com/o/r/actions/runs/4",
    );
  });
});

const jsonl = (...events: object[]) =>
  events.map((event) => JSON.stringify(event)).join("\n");
const at = (time: string, type: string, content: unknown) => ({
  type,
  timestamp: `2026-12-01T${time}.000Z`,
  message: { role: type, content },
});

describe("timeline", () => {
  it("gives one line per prompt, assistant text, tool call and result", () => {
    expect(
      timeline(
        jsonl(
          at("21:04:21", "user", "Review pull request #338"),
          at("21:04:23", "assistant", [
            { type: "text", text: "Starting the review." },
            {
              type: "tool_use",
              id: "t1",
              name: "Bash",
              input: { command: "pnpm check" },
            },
          ]),
          at("21:04:30", "user", [
            { type: "tool_result", tool_use_id: "t1", content: "all green" },
          ]),
          at("21:04:31", "user", [
            {
              type: "tool_result",
              tool_use_id: "t2",
              content: [{ type: "text", text: "Command not found" }],
              is_error: true,
            },
          ]),
        ),
      ),
    ).toEqual([
      "21:04:21 user: Review pull request #338",
      "21:04:23 assistant: Starting the review.",
      '21:04:23 tool Bash: {"command":"pnpm check"}',
      "21:04:30 result: all green",
      "21:04:31 ERROR result: Command not found",
    ]);
  });

  it("puts each event on one line, cut to 200 characters", () => {
    const [line] = timeline(
      jsonl(
        at("21:04:21", "assistant", [
          { type: "text", text: `a\nb${"x".repeat(300)}` },
        ]),
      ),
    );
    expect(line).toBe(`21:04:21 assistant: a b${"x".repeat(196)}…`);
  });

  it("leaves out images, API blobs and other bookkeeping", () => {
    expect(
      timeline(
        jsonl(
          {
            type: "api-request-blob",
            message: {
              role: "user",
              content: [{ type: "text", text: "system prompt" }],
            },
          },
          { type: "attachment", timestamp: "2026-12-01T21:04:21.000Z" },
          at("21:04:22", "assistant", [{ type: "thinking", thinking: "" }]),
          at("21:04:23", "user", [
            {
              type: "tool_result",
              tool_use_id: "t1",
              content: [
                { type: "text", text: "Screenshot:" },
                { type: "image", source: { type: "base64", data: "iVBORw0K" } },
              ],
            },
          ]),
        ),
      ),
    ).toEqual(["21:04:23 result: Screenshot: [image]"]);
  });
});
