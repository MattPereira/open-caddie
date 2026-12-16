import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, onTestFinished } from "vitest";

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
  readRetroPages,
  selectNotRetroed,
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
      notRetroed: false,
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
      notRetroed: false,
    });
  });

  it("reads --not-retroed, which takes no run ids", () => {
    expect(parseRemoteAfkRunsArgs(["--not-retroed"], now).notRetroed).toBe(
      true,
    );
    expect(() =>
      parseRemoteAfkRunsArgs(["--not-retroed", "46075484519"], now),
    ).toThrow(/--not-retroed/);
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
      attempt: 2,
    });
  });

  it("reads the remote-agent-run prefix older artifacts carry", () => {
    expect(
      parseArtifactName("remote-agent-run.implement-spec.decompose.2"),
    ).toEqual({
      workflow: "implement-spec",
      job: "decompose",
      attempt: 2,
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

  it("reads attempts past 9", () => {
    expect(parseArtifactName("remote-afk-run.review.review.12")).toEqual({
      workflow: "review",
      job: "review",
      attempt: 12,
    });
  });
});

const artifact = (
  runId: string,
  workflow: string,
  createdAt: string,
  { attempt = 1, job = workflow, expiresAt = "2027-02-27T00:00:00Z" } = {},
): RemoteAfkRunArtifact => ({
  name: `remote-afk-run.${workflow}.${job}.${attempt}`,
  runId,
  workflow,
  job,
  attempt,
  createdAt,
  expiresAt,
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

describe("selectNotRetroed", () => {
  const options = parseRemoteAfkRunsArgs(["--not-retroed"], now);
  const names = (selection: { artifacts: RemoteAfkRunArtifact[] }) =>
    selection.artifacts.map(({ name }) => name);

  it("leaves out run attempts listed on a Retro page", () => {
    const artifacts = [
      artifact("5", "review", "2026-11-29T10:00:00Z"),
      artifact("4", "implement", "2026-11-28T10:00:00Z"),
      artifact("3", "explore", "2026-11-25T10:00:00Z"),
      artifact("2", "review", "2026-11-20T10:00:00Z"),
    ];
    expect(
      names(
        selectNotRetroed(
          artifacts,
          options,
          [retroPage("2/1"), retroPage("3/1", "4/1")],
          now,
        ),
      ),
    ).toEqual(["remote-afk-run.review.review.1"]);
  });

  it("selects artifacts with either prefix", () => {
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
    expect(
      names(
        selectNotRetroed(remoteAfkRunArtifacts(listed), options, [], now),
      ),
    ).toEqual([
      "remote-afk-run.review.review.1",
      "remote-agent-run.implement.implement.1",
    ]);
  });

  it("keeps every job of an unretroed attempt", () => {
    const artifacts = [
      artifact("6", "implement-spec", "2026-11-29T11:00:00Z", {
        job: "implement",
      }),
      artifact("6", "implement-spec", "2026-11-29T10:00:00Z", {
        job: "decompose",
      }),
    ];
    expect(names(selectNotRetroed(artifacts, options, [], now))).toEqual([
      "remote-afk-run.implement-spec.implement.1",
      "remote-afk-run.implement-spec.decompose.1",
    ]);
  });

  it("takes a re-run's new attempt even when the first was retroed", () => {
    const artifacts = [
      artifact("5", "review", "2026-11-29T10:00:00Z", { attempt: 2 }),
      artifact("5", "review", "2026-11-28T10:00:00Z", { attempt: 1 }),
    ];
    expect(
      names(selectNotRetroed(artifacts, options, [retroPage("5/1")], now)),
    ).toEqual(["remote-afk-run.review.review.2"]);
  });

  it("reads Retro pages with an empty run list or no front matter", () => {
    const artifacts = [artifact("5", "review", "2026-11-29T10:00:00Z")];
    expect(
      names(
        selectNotRetroed(
          artifacts,
          options,
          [retroPage(), "# Notes\n\n- 5/1\n"],
          now,
        ),
      ),
    ).toEqual(["remote-afk-run.review.review.1"]);
  });

  it("reads quoted run attempts and inline lists", () => {
    const artifacts = [
      artifact("6", "review", "2026-11-29T10:00:00Z"),
      artifact("5", "review", "2026-11-29T10:00:00Z"),
      artifact("4", "review", "2026-11-28T10:00:00Z"),
    ];
    expect(
      names(
        selectNotRetroed(
          artifacts,
          options,
          [retroPage('"6/1"'), "---\nruns: [5/1, '4/1']\n---\n"],
          now,
        ),
      ),
    ).toEqual([]);
  });

  it("warns of each unretroed attempt that expires within 14 days", () => {
    const artifacts = [
      artifact("7", "review", "2026-11-29T10:00:00Z", {
        expiresAt: "2026-12-13T12:00:01Z",
      }),
      artifact("6", "review", "2026-11-28T10:00:00Z", {
        expiresAt: "2026-12-13T12:00:00Z",
      }),
      artifact("5", "explore", "2026-11-27T10:00:00Z", {
        expiresAt: "2026-12-01T00:00:00Z",
      }),
      artifact("4", "explore", "2026-11-26T10:00:00Z", {
        expiresAt: "2026-12-01T00:00:00Z",
      }),
    ];
    expect(
      selectNotRetroed(artifacts, options, [retroPage("4/1")], now).warnings,
    ).toEqual([
      "Run 6 attempt 1 (review) expires 2026-12-13T12:00:00Z: Retro it before then.",
      "Run 5 attempt 1 (explore) expires 2026-12-01T00:00:00Z: Retro it before then.",
    ]);
  });

  it("still filters by workflow, --since and --last", () => {
    const artifacts = [
      artifact("5", "review", "2026-11-29T10:00:00Z"),
      artifact("4", "implement", "2026-11-28T10:00:00Z"),
      artifact("3", "explore", "2026-11-25T10:00:00Z"),
      artifact("2", "review", "2026-11-20T10:00:00Z"),
    ];
    expect(
      selectNotRetroed(
        artifacts,
        { ...options, workflows: ["review"] },
        [],
        now,
      ).artifacts.map(({ runId }) => runId),
    ).toEqual(["5", "2"]);
    expect(
      selectNotRetroed(
        artifacts,
        { ...options, since: new Date("2026-11-26T00:00:00Z") },
        [],
        now,
      ).artifacts.map(({ runId }) => runId),
    ).toEqual(["5", "4"]);
    expect(
      selectNotRetroed(artifacts, { ...options, last: 2 }, [], now).artifacts.map(
        ({ runId }) => runId,
      ),
    ).toEqual(["5", "4"]);
  });

  it("takes the newest attempts when given artifacts oldest first", () => {
    const artifacts = [
      artifact("2", "review", "2026-11-20T10:00:00Z"),
      artifact("3", "explore", "2026-11-25T10:00:00Z"),
      artifact("4", "implement", "2026-11-28T09:00:00Z", { job: "build" }),
      artifact("4", "implement", "2026-11-28T10:00:00Z"),
      artifact("5", "review", "2026-11-29T10:00:00Z"),
    ];
    expect(
      names(selectNotRetroed(artifacts, { ...options, last: 2 }, [], now)),
    ).toEqual([
      "remote-afk-run.review.review.1",
      "remote-afk-run.implement.implement.1",
      "remote-afk-run.implement.build.1",
    ]);
  });

  it("takes every unretroed attempt when --last isn't given", () => {
    const artifacts = Array.from({ length: 12 }, (_, i) =>
      artifact(String(100 - i), "review", "2026-11-29T10:00:00Z"),
    );
    expect(selectNotRetroed(artifacts, options, [], now).artifacts).toHaveLength(
      12,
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
