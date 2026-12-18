import { describe, expect, it } from "vitest";

import {
  type RemoteAfkRunArtifact,
  type RemoteAfkRunManifest,
  ageIdentityPath,
  remoteAfkRunArtifacts,
  remoteAfkRunsDir,
  runSummary,
  timeline,
  artifactsToDownload,
  parseRemoteAfkRunsArgs,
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

describe("parseRemoteAfkRunsArgs", () => {
  it("defaults to every workflow, with no --last given", () => {
    expect(parseRemoteAfkRunsArgs([], now)).toEqual({
      runIds: [],
      last: undefined,
      since: undefined,
      workflows: [],
    });
  });

  it("reads every option", () => {
    expect(
      parseRemoteAfkRunsArgs(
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
      parseRemoteAfkRunsArgs(["46075484519", "46075484520"], now).runIds,
    ).toEqual(["46075484519", "46075484520"]);
  });

  it("rejects a bad --last or run id", () => {
    expect(() => parseRemoteAfkRunsArgs(["--last", "0"], now)).toThrow(
      /--last/,
    );
    expect(() => parseRemoteAfkRunsArgs(["--last", "x"], now)).toThrow(
      /--last/,
    );
    expect(() => parseRemoteAfkRunsArgs(["abc"], now)).toThrow(/run id/);
    expect(() => parseRemoteAfkRunsArgs(["x123"], now)).toThrow(/run id/);
    expect(() => parseRemoteAfkRunsArgs(["123x"], now)).toThrow(/run id/);
  });

  it("accepts --last 1", () => {
    expect(parseRemoteAfkRunsArgs(["--last", "1"], now).last).toBe(1);
  });
});

describe("parseArtifactName", () => {
  it("reads the workflow and job, hyphens and all", () => {
    expect(
      parseArtifactName("remote-afk-run.implement-spec.decompose.2"),
    ).toEqual({
      workflow: "implement-spec",
      job: "decompose",
      n: 2,
    });
  });

  it("reads the remote-agent-run prefix older artifacts carry", () => {
    expect(
      parseArtifactName("remote-agent-run.implement-spec.decompose.2"),
    ).toEqual({
      workflow: "implement-spec",
      job: "decompose",
      n: 2,
    });
  });

  it("ignores other artifacts", () => {
    expect(parseArtifactName("explore-evidence")).toBeUndefined();
    expect(parseArtifactName("remote-afk-run.review.review")).toBeUndefined();
    expect(
      parseArtifactName("old-remote-afk-run.review.review.1"),
    ).toBeUndefined();
    expect(
      parseArtifactName("remote-afk-run.review.review.1.zip"),
    ).toBeUndefined();
  });

  it("reads a run numbered past 9", () => {
    expect(parseArtifactName("remote-afk-run.review.review.12")).toEqual({
      workflow: "review",
      job: "review",
      n: 12,
    });
  });
});

const artifact = (
  runId: string,
  workflow: string,
  createdAt: string,
  { n = 1, job = workflow, expiresAt = "2027-02-27T00:00:00Z" } = {},
): RemoteAfkRunArtifact => ({
  name: `remote-afk-run.${workflow}.${job}.${n}`,
  runId,
  workflow,
  job,
  n,
  createdAt,
  expiresAt,
});

describe("remoteAfkRunArtifacts", () => {
  it("keeps artifacts with either prefix, and drops the rest", () => {
    const listed = [
      {
        name: "remote-afk-run.review.review.1",
        runId: "5",
        createdAt: "2026-11-29T10:00:00Z",
        expiresAt: "2027-02-27T00:00:00Z",
      },
      {
        name: "explore-evidence",
        runId: "5",
        createdAt: "2026-11-29T10:00:00Z",
        expiresAt: "2027-02-27T00:00:00Z",
      },
      {
        name: "remote-agent-run.implement.implement.1",
        runId: "4",
        createdAt: "2026-11-28T10:00:00Z",
        expiresAt: "2027-02-26T00:00:00Z",
      },
    ];
    expect(remoteAfkRunArtifacts(listed)).toEqual([
      { ...listed[0], workflow: "review", job: "review", n: 1 },
      { ...listed[2], workflow: "implement", job: "implement", n: 1 },
    ]);
  });
});

describe("selectRunIds", () => {
  const artifacts = [
    artifact("5", "review", "2026-11-29T10:00:00Z"),
    artifact("4", "implement", "2026-11-28T10:00:00Z"),
    artifact("4", "implement", "2026-11-28T09:00:00Z"),
    artifact("3", "explore", "2026-11-25T10:00:00Z"),
    artifact("2", "review", "2026-11-20T10:00:00Z"),
  ];
  const options = parseRemoteAfkRunsArgs([], now);

  it("takes the newest runs, once each, up to --last", () => {
    expect(selectRunIds(artifacts, options)).toHaveLength(4);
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

  it("takes the newest runs when given artifacts oldest first", () => {
    expect(
      selectRunIds(artifacts.toReversed(), { ...options, last: 3 }),
    ).toEqual(["5", "4", "3"]);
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
      "/home/me/.config/age/remote-afk-runs.txt",
    );
  });

  it("takes REMOTE_AFK_RUNS_AGE_KEY over the default", () => {
    expect(
      ageIdentityPath({ REMOTE_AFK_RUNS_AGE_KEY: "/keys/k.txt" }, "/home/me"),
    ).toBe("/keys/k.txt");
  });

  it("ignores an empty REMOTE_AFK_RUNS_AGE_KEY", () => {
    expect(ageIdentityPath({ REMOTE_AFK_RUNS_AGE_KEY: "" }, "/home/me")).toBe(
      "/home/me/.config/age/remote-afk-runs.txt",
    );
  });
});

describe("remoteAfkRunsDir", () => {
  it("defaults to the shared archive in the XDG data directory under home", () => {
    expect(remoteAfkRunsDir({}, "/home/me")).toBe(
      "/home/me/.local/share/open-caddie/remote-afk-runs",
    );
  });

  it("follows XDG_DATA_HOME", () => {
    expect(remoteAfkRunsDir({ XDG_DATA_HOME: "/data" }, "/home/me")).toBe(
      "/data/open-caddie/remote-afk-runs",
    );
  });

  it("takes REMOTE_AFK_RUNS_DIR over the default", () => {
    expect(
      remoteAfkRunsDir(
        { REMOTE_AFK_RUNS_DIR: "/archive", XDG_DATA_HOME: "/data" },
        "/home/me",
      ),
    ).toBe("/archive");
  });

  it("ignores empty REMOTE_AFK_RUNS_DIR and XDG_DATA_HOME", () => {
    expect(
      remoteAfkRunsDir(
        { REMOTE_AFK_RUNS_DIR: "", XDG_DATA_HOME: "" },
        "/home/me",
      ),
    ).toBe("/home/me/.local/share/open-caddie/remote-afk-runs");
  });
});

describe("artifactsToDownload", () => {
  const names = [
    "remote-afk-run.review.review.1",
    "remote-afk-run.review.review.2",
    "remote-agent-run.review.review.3",
    "explore-evidence",
  ];

  it("fetches each Remote AFK run artifact with no manifest.json yet", () => {
    expect(
      artifactsToDownload(
        names,
        (name) => name === "remote-afk-run.review.review.1",
      ),
    ).toEqual([
      "remote-afk-run.review.review.2",
      "remote-agent-run.review.review.3",
    ]);
  });

  it("fetches nothing once every artifact has its manifest", () => {
    expect(artifactsToDownload(names, () => true)).toEqual([]);
  });
});

describe("runSummary", () => {
  it("gives the run's dir, then workflow, job, subject, status, finish and URL", () => {
    const manifest: RemoteAfkRunManifest = {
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
        "/archive/4/remote-afk-run.implement.implement.1",
        manifest,
      ),
    ).toBe(
      "/archive/4/remote-afk-run.implement.implement.1\n  Agent — Implement A Ticket / implement, issue 176: failure, 2026-11-28T10:00:00Z. https://github.com/o/r/actions/runs/4",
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

  const toolResult = (content: string, is_error = false) =>
    at("21:04:30", "user", [
      { type: "tool_result", tool_use_id: "t1", content, is_error },
    ]);

  it("keeps the agent's own messages whole, each on one line", () => {
    expect(
      timeline(
        jsonl(
          at("21:04:21", "assistant", [
            { type: "text", text: `a\nb${"x".repeat(3000)}` },
          ]),
        ),
      ),
    ).toEqual([`21:04:21 assistant: a b${"x".repeat(3000)}`]);
  });

  it("cuts prompts to 200 characters and tool calls to 500", () => {
    expect(
      timeline(
        jsonl(
          at("21:04:21", "user", "p".repeat(201)),
          at("21:04:22", "assistant", [
            { type: "tool_use", id: "t1", name: "Bash", input: "c".repeat(600) },
          ]),
        ),
      ),
    ).toEqual([
      `21:04:21 user: ${"p".repeat(200)}…`,
      `21:04:22 tool Bash: "${"c".repeat(499)}…`,
    ]);
  });

  it("keeps both ends of a result, and more of an error", () => {
    const output = `${"a".repeat(1000)}${"-".repeat(1000)}${"z".repeat(500)}`;
    expect(
      timeline(jsonl(toolResult(output), toolResult(output, true))),
    ).toEqual([
      `21:04:30 result: ${"a".repeat(200)}…${"z".repeat(200)}`,
      `21:04:30 ERROR result: ${"a".repeat(1000)}…${"z".repeat(500)}`,
    ]);
  });

  it("leaves a result that fits uncut", () => {
    expect(timeline(jsonl(toolResult("x".repeat(400))))).toEqual([
      `21:04:30 result: ${"x".repeat(400)}`,
    ]);
  });

  it("shows how long a tool call took from 30 seconds up", () => {
    const call = (id: string, time: string) =>
      at(time, "assistant", [
        { type: "tool_use", id, name: "Bash", input: {} },
      ]);
    const result = (id: string, time: string) =>
      at(time, "user", [
        { type: "tool_result", tool_use_id: id, content: "done" },
      ]);
    expect(
      timeline(
        jsonl(
          call("t1", "21:04:00"),
          call("t2", "21:04:01"),
          result("t1", "21:04:30"),
          result("t2", "21:04:30"),
        ),
      ).slice(2),
    ).toEqual(["21:04:30 result (30s): done", "21:04:30 result: done"]);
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
