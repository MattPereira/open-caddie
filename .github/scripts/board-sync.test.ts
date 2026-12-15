import { describe, expect, it } from "vitest";
import { syncBoard, targetFrom } from "./board-sync";
import type { BoardGitHub, Card, Issue } from "./board-sync-github";

const ignore = () => {};

function issue(overrides: Partial<Issue> = {}): Issue {
  return {
    number: 1,
    open: true,
    labels: [],
    openClosingPulls: 0,
    parent: null,
    openSubIssues: [],
    openBlockers: 0,
    openBlockedIssuesInRepo: [],
    ...overrides,
  };
}

function fakeGitHub(
  issues: Issue[],
  overrides: Partial<BoardGitHub> = {},
): BoardGitHub & { written: Map<number, Card> } {
  const written = new Map<number, Card>();
  return {
    written,
    readIssue: async (n) => {
      const found = issues.find((i) => i.number === n);
      if (!found) throw new Error(`No issue #${n}.`);
      return found;
    },
    openIssues: async () => issues.filter((i) => i.open).map((i) => i.number),
    issuesClosedBy: async () => [],
    setCard: async (n, card) => {
      written.set(n, card);
    },
    ...overrides,
  };
}

async function cardFor(overrides: Partial<Issue>): Promise<Card | undefined> {
  const gh = fakeGitHub([issue(overrides)]);
  await syncBoard({ issues: [1] }, gh, ignore);
  return gh.written.get(1);
}

describe("board status", () => {
  it.each([
    [[], "Triage"],
    [["bug"], "Triage"],
    [["needs-triage"], "Triage"],
    [["needs-info"], "Triage"],
    [["ready-for-agent"], "Ready for Agent"],
    [["agent:queued"], "In progress"],
    [["agent:implement"], "In progress"],
    [["agent:explore"], "In progress"],
    [["agent:implement-spec"], "In progress"],
    [["ready-for-human"], "Ready for Human"],
    [["agent:in-progress"], "In progress"],
    [["local-afk"], "In progress"],
    [["human:in-progress"], "In progress"],
    [["ready-for-human", "human:in-progress"], "In progress"],
    [["agent:blocked"], "Needs Human"],
    [["needs-a-human"], "Needs Human"],
  ])("shows an open issue labelled %j in %s", async (labels, status) => {
    expect((await cardFor({ labels }))?.status).toBe(status);
  });

  it.each([
    [["ready-for-agent"], 1, "Blocked"],
    [["ready-for-human"], 2, "Blocked"],
    [["ready-for-agent"], 0, "Ready for Agent"],
    [["ready-for-human"], 0, "Ready for Human"],
    [["wait:dependency"], 0, "Blocked"],
    [["ready-for-agent", "wait:dependency"], 0, "Blocked"],
    [["wait:dependency", "agent:in-progress"], 0, "In progress"],
    [["wait:dependency", "agent:queued"], 0, "In progress"],
    [[], 1, "Triage"],
    [["needs-triage"], 1, "Triage"],
    [["agent:in-progress"], 1, "In progress"],
    [["needs-a-human"], 1, "Needs Human"],
  ])(
    "shows an open issue labelled %j with %i open blockers in %s",
    async (labels, openBlockers, status) => {
      expect((await cardFor({ labels, openBlockers }))?.status).toBe(status);
    },
  );

  it("shows an issue with an open PR that closes it in In review", async () => {
    expect((await cardFor({ openClosingPulls: 1 }))?.status).toBe("In review");
  });

  it("shows a parent with an open sub-issue in In progress", async () => {
    expect((await cardFor({ openSubIssues: [[]] }))?.status).toBe(
      "In progress",
    );
  });

  it("shows a closed parent with an open sub-issue in Done", async () => {
    expect((await cardFor({ open: false, openSubIssues: [[]] }))?.status).toBe(
      "Done",
    );
  });

  it("shows a human:in-progress issue with an open PR in In review, and closed in Done", async () => {
    const labels = ["ready-for-human", "human:in-progress"];
    expect((await cardFor({ labels, openClosingPulls: 1 }))?.status).toBe(
      "In review",
    );
    expect((await cardFor({ labels, open: false }))?.status).toBe("Done");
  });

  it("shows a closed issue in Done", async () => {
    expect((await cardFor({ open: false, labels: ["wontfix"] }))?.status).toBe(
      "Done",
    );
  });

  it.each([
    [{ labels: ["needs-triage", "ready-for-agent"] }, "Ready for Agent"],
    [{ labels: ["ready-for-agent", "agent:queued"] }, "In progress"],
    [{ labels: ["agent:queued", "ready-for-human"] }, "In progress"],
    [{ labels: ["agent:queued", "agent:in-progress"] }, "In progress"],
    [{ labels: ["ready-for-agent", "agent:blocked"] }, "Needs Human"],
    [{ labels: ["agent:in-progress", "ready-for-human"] }, "In progress"],
    [{ labels: ["agent:in-progress"], openClosingPulls: 1 }, "In review"],
    [{ labels: ["agent:blocked"], openClosingPulls: 2 }, "In review"],
    [{ labels: ["needs-a-human"], openClosingPulls: 1, open: false }, "Done"],
    [
      { labels: ["ready-for-agent", "agent:queued"], openBlockers: 1 },
      "In progress",
    ],
    [
      { labels: ["ready-for-human"], openBlockers: 1, openSubIssues: [[]] },
      "In progress",
    ],
    [
      { labels: ["ready-for-agent"], openBlockers: 1, openClosingPulls: 1 },
      "In review",
    ],
    [{ labels: ["ready-for-agent"], openBlockers: 1, open: false }, "Done"],
  ])(
    "lets the last matching rule win for %j: %s",
    async (overrides, status) => {
      expect((await cardFor(overrides))?.status).toBe(status);
    },
  );
});

describe("board lane", () => {
  it.each([
    [["local-afk"], "Local AFK"],
    [["local-afk", "ready-for-human", "agent:blocked"], "Local AFK"],
    [["local-afk", "ready-for-agent"], "Local AFK"],
    [["ready-for-human"], "HITL"],
    [["human:in-progress"], "HITL"],
    [["needs-a-human"], "HITL"],
    [["needs-a-human", "agent:blocked"], "HITL"],
    [["ready-for-agent"], "Remote AFK"],
    [["agent:blocked"], "Remote AFK"],
    [["agent:review"], "Remote AFK"],
    [[], null],
    [["needs-triage", "bug"], null],
    [["wait:dependency"], null],
  ])("puts an issue labelled %j in lane %s", async (labels, lane) => {
    expect((await cardFor({ labels }))?.lane).toBe(lane);
  });

  it.each([
    [[["expand-contract"]], "Remote AFK"],
    [[["bug"], ["expand-contract", "agent:in-progress"]], "Remote AFK"],
    [[["ready-for-human"]], null],
  ])(
    "puts a parent whose open sub-issues are labelled %j in lane %s",
    async (openSubIssues, lane) => {
      expect((await cardFor({ openSubIssues }))?.lane).toBe(lane);
    },
  );
});

describe("which issues a sync writes", () => {
  it("writes each issue it's given", async () => {
    const gh = fakeGitHub([
      issue({ number: 1, labels: ["ready-for-agent"] }),
      issue({ number: 2, labels: ["ready-for-human"] }),
      issue({ number: 3 }),
    ]);
    await syncBoard({ issues: [1, 2] }, gh, ignore);
    expect(Object.fromEntries(gh.written)).toEqual({
      1: { status: "Ready for Agent", lane: "Remote AFK" },
      2: { status: "Ready for Human", lane: "HITL" },
    });
  });

  it("resyncs every open issue", async () => {
    const gh = fakeGitHub([
      issue({ number: 1, labels: ["local-afk"] }),
      issue({ number: 2, open: false }),
      issue({ number: 3 }),
    ]);
    await syncBoard("all", gh, ignore);
    expect(Object.fromEntries(gh.written)).toEqual({
      1: { status: "In progress", lane: "Local AFK" },
      3: { status: "Triage", lane: null },
    });
  });

  it("syncs only the issues a PR closes", async () => {
    const gh = fakeGitHub(
      [
        issue({ number: 1, openClosingPulls: 1 }),
        issue({ number: 2, open: false }),
        issue({ number: 3 }),
      ],
      {
        issuesClosedBy: async (pull) => (pull === 50 ? [1, 2] : []),
      },
    );
    await syncBoard({ pull: 50 }, gh, ignore);
    expect(Object.fromEntries(gh.written)).toEqual({
      1: { status: "In review", lane: null },
      2: { status: "Done", lane: null },
    });
  });

  it("syncs the rest when one issue fails, logs it as an Actions ::error:: annotation, then fails the run", async () => {
    const gh = fakeGitHub([issue({ number: 1 }), issue({ number: 2 })], {
      readIssue: async (n) => {
        if (n === 1) throw new Error("rate limited");
        return issue({ number: n });
      },
    });
    const lines: string[] = [];
    await expect(
      syncBoard("all", gh, (line) => lines.push(line)),
    ).rejects.toThrow("#1");
    expect([...gh.written.keys()]).toEqual([2]);
    expect(lines).toEqual([
      "::error::#1 not synced: Error: rate limited",
      "#2: Triage, lane (none)",
    ]);
  });

  it("syncs only the issue a dispatch names", async () => {
    const gh = fakeGitHub([
      issue({ number: 1, labels: ["agent:in-progress"] }),
      issue({ number: 2 }),
    ]);
    await syncBoard(targetFrom({ ISSUE: "1" }), gh, ignore);
    expect(Object.fromEntries(gh.written)).toEqual({
      1: { status: "In progress", lane: "Remote AFK" },
    });
  });

  it("resyncs every open issue when a dispatch names none", async () => {
    const gh = fakeGitHub([issue({ number: 1 }), issue({ number: 2 })]);
    await syncBoard(targetFrom({ ISSUE: "" }), gh, ignore);
    expect([...gh.written.keys()]).toEqual([1, 2]);
  });

  it.each([
    [{ ISSUE: "#12" }, 'ISSUE must be a number, got "#12".'],
    [{ ISSUE: "12x" }, 'ISSUE must be a number, got "12x".'],
    [{ PULL: "pr-5" }, 'PULL must be a number, got "pr-5".'],
  ])(
    "refuses a target that isn't a number rather than syncing nothing: %j",
    (env, message) => {
      expect(() => targetFrom(env)).toThrow(message);
    },
  );

  it("syncs the PR's issues on a PR event", async () => {
    const gh = fakeGitHub([issue({ number: 1 }), issue({ number: 2 })], {
      issuesClosedBy: async (pull) => (pull === 50 ? [2] : []),
    });
    await syncBoard(targetFrom({ ISSUE: "", PULL: "50" }), gh, ignore);
    expect([...gh.written.keys()]).toEqual([2]);
  });

  it("syncs a synced issue's parent once", async () => {
    const gh = fakeGitHub([
      issue({ number: 1, openSubIssues: [["expand-contract"]] }),
      issue({ number: 2, parent: 1 }),
      issue({ number: 3, parent: 1 }),
    ]);
    const lines: string[] = [];
    await syncBoard({ issues: [2, 3] }, gh, (line) => lines.push(line));
    expect(Object.fromEntries(gh.written)).toEqual({
      1: { status: "In progress", lane: "Remote AFK" },
      2: { status: "Triage", lane: null },
      3: { status: "Triage", lane: null },
    });
    expect(lines).toHaveLength(3);
  });

  it("resyncs the issues a closed blocker was blocking", async () => {
    const gh = fakeGitHub([
      issue({ number: 1, open: false, openBlockedIssuesInRepo: [2, 3] }),
      issue({ number: 2, labels: ["ready-for-agent"] }),
      issue({ number: 3, labels: ["ready-for-human"], openBlockers: 1 }),
    ]);
    await syncBoard({ issues: [1] }, gh, ignore);
    expect(Object.fromEntries(gh.written)).toEqual({
      1: { status: "Done", lane: null },
      2: { status: "Ready for Agent", lane: "Remote AFK" },
      3: { status: "Blocked", lane: "HITL" },
    });
  });

  it("resyncs the issues a reopened blocker is blocking", async () => {
    const gh = fakeGitHub([
      issue({ number: 1, openBlockedIssuesInRepo: [2] }),
      issue({ number: 2, labels: ["ready-for-agent"], openBlockers: 1 }),
    ]);
    await syncBoard({ issues: [1] }, gh, ignore);
    expect(gh.written.get(2)).toEqual({
      status: "Blocked",
      lane: "Remote AFK",
    });
  });

  it("syncs a blocked issue once on a full resync", async () => {
    const gh = fakeGitHub([
      issue({ number: 1, open: false, openBlockedIssuesInRepo: [2] }),
      issue({ number: 2, labels: ["ready-for-agent"] }),
    ]);
    const lines: string[] = [];
    await syncBoard({ issues: [1, 2] }, gh, (line) => lines.push(line));
    expect(lines).toHaveLength(2);
  });

  it("writes nothing for a PR that closes no issue", async () => {
    const gh = fakeGitHub([issue()]);
    await syncBoard({ pull: 50 }, gh, ignore);
    expect(gh.written.size).toBe(0);
  });
});
