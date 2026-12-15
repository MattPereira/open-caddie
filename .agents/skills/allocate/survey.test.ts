import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  buildPicture,
  FACTORY_FORBIDDEN,
  checksState,
  orcaInfo,
  parseStatus,
  parseWorktrees,
  type Raw,
  type RawIssue,
  type RawItem,
  type RawPr,
  type OrcaWorktree,
  type RawWorktree,
} from "./survey";

const ME = "me";
const NOW = new Date("2026-12-07T00:00:00Z");

type Card = {
  n: number;
  status: string;
  lane?: string;
  priority?: string;
  size?: string;
  labels?: string[];
  body?: string;
  ageDays?: number;
};

function item({ n, status, lane, priority, size }: Card): RawItem {
  return {
    content: { number: n, type: "Issue" },
    status,
    ...(lane && { lane }),
    ...(priority && { priority }),
    ...(size && { size }),
  };
}

function issue({ n, labels = [], body = "", ageDays = 0 }: Card): RawIssue {
  return {
    number: n,
    title: `issue ${n}`,
    body,
    createdAt: new Date(NOW.getTime() - ageDays * 86_400_000).toISOString(),
    labels: labels.map((name) => ({ name })),
    comments: [],
  };
}

function pr(number: number, over: Partial<RawPr> = {}): RawPr {
  return {
    number,
    title: `pr ${number}`,
    body: "",
    author: { login: ME },
    headRefName: `agent/issue-${number}`,
    isDraft: false,
    reviewDecision: "",
    statusCheckRollup: [{ conclusion: "SUCCESS" }],
    closingIssuesReferences: [],
    comments: [],
    ...over,
  };
}

const main: RawWorktree = {
  path: "/repo",
  branch: "main",
  isMain: true,
  status: null,
  orca: null,
};

const basename = (path: string) => path.split("/").at(-1) ?? "";

function worktree(path: string, over: Partial<RawWorktree> = {}): RawWorktree {
  return {
    path,
    branch: basename(path),
    isMain: false,
    status: { upstream: "origin/x", ahead: 0, behind: 0, dirty: 0 },
    orca: { comment: "", live: true, agents: [] },
    ...over,
  };
}

function picture(cards: Card[], over: Partial<Raw> = {}) {
  return buildPicture(
    {
      repo: "o/r",
      me: ME,
      items: cards.map(item),
      issues: cards.map(issue),
      prs: [],
      worktrees: [main],
      warnings: [],
      ...over,
    },
    NOW,
  );
}

const ready = (n: number, over: Partial<Card> = {}): Card => ({
  n,
  status: "Ready for Agent",
  lane: "Remote AFK",
  labels: ["ready-for-agent"],
  priority: "P1",
  size: "M",
  ...over,
});

const shape = (items: { n: number | null; action: string; why: string }[]) =>
  items.map(({ n, action, why }) => ({ n, action, why }));

describe("checksState", () => {
  it("is red when any check fails, even with others pending", () => {
    expect(checksState([{ conclusion: "" }, { conclusion: "FAILURE" }])).toBe(
      "red",
    );
    expect(checksState([{ state: "ERROR" }])).toBe("red");
  });

  it("is pending while a check has no conclusion", () => {
    expect(
      checksState([
        { conclusion: "SUCCESS" },
        { conclusion: "", status: "IN_PROGRESS" },
      ]),
    ).toBe("pending");
    expect(checksState([{ state: "PENDING" }])).toBe("pending");
  });

  it("is green when every check succeeded, was skipped or neutral", () => {
    expect(
      checksState([
        { conclusion: "SUCCESS" },
        { conclusion: "SKIPPED" },
        { state: "SUCCESS" },
      ]),
    ).toBe("green");
    expect(checksState([])).toBe("green");
  });
});

describe("interrupts", () => {
  it("lists PRs to fix, then merge, then review", () => {
    const result = picture([], {
      prs: [
        pr(1),
        pr(2, { statusCheckRollup: [{ conclusion: "FAILURE" }] }),
        pr(3, { reviewDecision: "APPROVED" }),
        pr(4, { headRefName: "4-mine" }),
        pr(5, { reviewDecision: "CHANGES_REQUESTED" }),
        pr(6, { isDraft: true }),
      ],
    });
    expect(shape(result.interrupts)).toEqual([
      { n: 2, action: "fix", why: "agent PR, checks red" },
      { n: 5, action: "fix", why: "agent PR, changes requested" },
      { n: 3, action: "merge", why: "agent PR, checks green" },
      { n: 4, action: "merge", why: "your PR, checks green" },
      { n: 1, action: "review", why: "agent PR, checks green" },
      { n: 6, action: "review", why: "agent PR, draft" },
    ]);
  });

  it("puts PRs, idle worktrees with unsaved work, gone workers and Needs Human cards in that order", () => {
    const result = picture(
      [
        { n: 1, status: "Needs Human", labels: ["agent:blocked"] },
        { n: 2, status: "In progress", lane: "Local AFK", labels: ["local-afk"] },
      ],
      {
        prs: [pr(10)],
        worktrees: [
          main,
          worktree("/wt/7-idle", {
            orca: null,
            status: { upstream: null, ahead: 0, behind: 0, dirty: 2 },
          }),
          worktree("/wt/8-busy", {
            status: { upstream: "origin/x", ahead: 3, behind: 0, dirty: 1 },
          }),
          worktree("/wt/9-clean", { orca: null }),
        ],
      },
    );
    expect(shape(result.interrupts)).toEqual([
      { n: 10, action: "review", why: "agent PR, checks green" },
      { n: 7, action: "resume", why: "2 dirty files, no upstream" },
      { n: 2, action: "resume", why: "local worker gone" },
      { n: 1, action: "unblock", why: "agent:blocked" },
    ]);
  });

  it("drops bot comments from the detail", () => {
    const result = picture([], {
      prs: [
        pr(1, {
          body: "Summary <!-- hidden -->",
          comments: [
            { author: { login: ME }, body: "Standards: PASS" },
            { author: { login: "vercel" }, body: "[vc]: blob" },
            { author: { login: "renovate[bot]" }, body: "bump" },
          ],
        }),
      ],
    });
    expect(result.interrupts[0]?.detail).toEqual({
      excerpt: "Summary",
      lastComment: "Standards: PASS",
    });
  });
});

describe("capacity", () => {
  it("counts a slot per human:in-progress card, live Local Worker, and Remote AFK card queued or running", () => {
    const result = picture(
      [
        { n: 1, status: "In progress", lane: "HITL", labels: ["human:in-progress"] },
        { n: 2, status: "In review", lane: "HITL", labels: ["human:in-progress"] },
        { n: 3, status: "In progress", lane: "Local AFK", labels: ["local-afk"] },
        { n: 4, status: "In progress", lane: "Local AFK", labels: ["local-afk"] },
        { n: 5, status: "In progress", lane: "Remote AFK", labels: ["agent:implement"] },
        { n: 6, status: "In progress", lane: "Remote AFK", labels: ["agent:in-progress"] },
        { n: 7, status: "Needs Human", lane: "Remote AFK", labels: ["agent:blocked"] },
      ],
      {
        prs: [pr(20, { closingIssuesReferences: [{ number: 2 }] })],
        worktrees: [
          main,
          worktree("/wt/3-live"),
          worktree("/wt/4-dead", { orca: { comment: "", live: false, agents: [] } }),
        ],
      },
    );
    expect(result.capacity).toEqual({
      HITL: { limit: 2, used: 1, free: 1 },
      "Local AFK": { limit: 3, used: 1, free: 2 },
      "Remote AFK": { limit: 5, used: 2, free: 3 },
    });
    expect(result.running.map((r) => [r.lane, r.n])).toEqual([
      ["HITL", 1],
      ["Local AFK", 3],
      ["Remote AFK", 5],
      ["Remote AFK", 6],
    ]);
  });

  it("keeps a live Local Worker's slot after it opens its PR, and calls a gone one an Interrupt only without a PR", () => {
    const local = (n: number): Card => ({
      n,
      status: "In review",
      lane: "Local AFK",
      labels: ["local-afk"],
    });
    const result = picture([local(1), local(2), local(3)], {
      prs: [
        pr(11, { closingIssuesReferences: [{ number: 1 }] }),
        pr(12, { closingIssuesReferences: [{ number: 2 }] }),
      ],
      worktrees: [
        main,
        worktree("/wt/1-live"),
        worktree("/wt/2-dead", { orca: { comment: "", live: false, agents: [] } }),
        worktree("/wt/3-dead", { orca: { comment: "", live: false, agents: [] } }),
      ],
    });
    expect(result.capacity["Local AFK"].used).toBe(1);
    expect(shape(result.interrupts).filter((i) => i.action === "resume")).toEqual([
      { n: 3, action: "resume", why: "local worker gone" },
    ]);
  });

  it("counts one Remote AFK slot per Remote Agent Run, so a spec chain takes one", () => {
    const factory = (n: number, status: string, labels: string[]): Card => ({
      n,
      status,
      lane: "Remote AFK",
      labels,
    });
    const result = picture([
      factory(1, "In progress", ["agent:implement-spec"]),
      factory(2, "In progress", ["agent:queued", "spec:1"]),
      factory(3, "In progress", ["agent:queued", "spec:1"]),
      factory(4, "In progress", ["agent:in-progress", "spec:1"]),
      factory(5, "In progress", ["agent:implement-spec"]),
      factory(6, "In progress", ["agent:explore"]),
      factory(7, "In progress", ["expand-contract-parent"]),
      factory(8, "Needs Human", ["agent:implement-spec", "agent:blocked"]),
      factory(9, "In review", ["agent:implement-spec"]),
    ]);
    expect(result.capacity["Remote AFK"].used).toBe(3);
    expect(result.running.map((r) => r.n)).toEqual([4, 5, 6]);
  });

  it("finds a Local Worker's worktree by its Orca comment", () => {
    const result = picture(
      [{ n: 3, status: "In progress", lane: "Local AFK", labels: ["local-afk"] }],
      {
        worktrees: [
          main,
          worktree("/wt/other", {
            orca: { comment: "#3 local-worker", live: true, agents: [] },
          }),
        ],
      },
    );
    expect(result.capacity["Local AFK"].used).toBe(1);
  });

  it("proposes no more than each lane's free slots and keeps the rest waiting", () => {
    const factory = [1, 2, 3, 4, 5, 6].map((n) => ready(n));
    const human = [7, 8, 9].map((n) =>
      ready(n, { status: "Ready for Human", lane: "HITL", labels: ["ready-for-human"] }),
    );
    const result = picture([
      ...factory,
      ...human,
      { n: 10, status: "In progress", lane: "HITL", labels: ["human:in-progress"] },
    ]);
    expect(result.plan["Remote AFK"].map((p) => p.n)).toEqual([1, 2, 3, 4, 5]);
    expect(result.plan.HITL.map((p) => p.n)).toEqual([7]);
    expect(result.waiting.map((w) => [w.lane, w.n])).toEqual([
      ["HITL", 8],
      ["HITL", 9],
      ["Remote AFK", 6],
    ]);
  });
});

describe("plan", () => {
  it("orders Ready cards by Priority, then Size, then age, and flags unprioritized ones last", () => {
    const result = picture([
      ready(1, { priority: "P2", size: "XS" }),
      ready(2, { priority: undefined, size: "XS", ageDays: 90 }),
      ready(3, { priority: "P0", size: "L" }),
      ready(4, { priority: "P1", size: "S", ageDays: 1 }),
      ready(5, { priority: "P1", size: "S", ageDays: 5 }),
    ]);
    expect(shape(result.plan["Remote AFK"])).toEqual([
      { n: 3, action: "implement", why: "" },
      { n: 5, action: "implement", why: "" },
      { n: 4, action: "implement", why: "" },
      { n: 1, action: "implement", why: "" },
      { n: 2, action: "implement", why: "unranked, run /prioritize" },
    ]);
  });

  it("starts Ready for Human cards in the HITL lane", () => {
    const result = picture([
      ready(1, { status: "Ready for Human", lane: "HITL", labels: ["ready-for-human"] }),
    ]);
    expect(shape(result.plan.HITL)).toEqual([
      { n: 1, action: "start", why: "" },
    ]);
  });

  it("sends a card that names a factory-forbidden path to Local AFK, and other cards never spill into Local AFK", () => {
    const result = picture(
      [
        ready(1, { body: "Update `lint-staged.config.mjs` and `.github/actions/x.yml`." }),
        ready(2, { body: "Edit .husky/pre-commit." }),
        ...[3, 4, 5, 6, 7, 8].map((n) => ready(n, { body: "Edit src/a.ts." })),
        { n: 9, status: "In progress", lane: "Local AFK", labels: ["local-afk"] },
        { n: 10, status: "In progress", lane: "Local AFK", labels: ["local-afk"] },
      ],
      { worktrees: [main, worktree("/wt/9-a"), worktree("/wt/10-b")] },
    );
    expect(shape(result.plan["Local AFK"])).toEqual([
      {
        n: 1,
        action: "build",
        why: "edits .github/, lint-staged.config.mjs, Remote AFK can't",
      },
    ]);
    expect(result.plan["Remote AFK"].map((p) => p.n)).toEqual([3, 4, 5, 6, 7]);
    expect(result.waiting.map((w) => [w.lane, w.n])).toEqual([
      ["Local AFK", 2],
      ["Remote AFK", 8],
    ]);
  });

  it("proposes only Ready cards", () => {
    const result = picture([
      { n: 1, status: "Triage" },
      { n: 2, status: "Blocked", lane: "Remote AFK", labels: ["ready-for-agent"] },
      { n: 3, status: "In review", lane: "Remote AFK", labels: ["ready-for-agent"] },
      { n: 4, status: "Done" },
    ]);
    expect(result.plan).toEqual({ HITL: [], "Local AFK": [], "Remote AFK": [] });
    expect(result.waiting).toEqual([]);
  });

  it("lists Triage cards and unranked Ready or Blocked cards as drift", () => {
    const result = picture([
      { n: 1, status: "Triage" },
      ready(2, { priority: undefined }),
      ready(3, { status: "Blocked", priority: undefined }),
      ready(4),
      { n: 5, status: "In progress", lane: "Remote AFK", labels: ["agent:in-progress"] },
    ]);
    expect(result.drift).toEqual({ triage: [1], unranked: [2, 3] });
  });

  it("skips board items that aren't open issues", () => {
    const result = buildPicture(
      {
        repo: "o/r",
        me: ME,
        items: [
          { content: { type: "DraftIssue" }, status: "Ready for Agent" },
          item(ready(1)),
        ],
        issues: [],
        prs: [],
        worktrees: [main],
        warnings: [],
      },
      NOW,
    );
    expect(result.plan["Remote AFK"]).toEqual([]);
  });
});

describe("worktrees", () => {
  it("explains each worktree's unfinished state", () => {
    const result = picture([], {
      prs: [pr(10, { headRefName: "with-pr" })],
      worktrees: [
        main,
        worktree("/wt/with-pr", {
          status: { upstream: "origin/with-pr", ahead: 2, behind: 0, dirty: 1 },
        }),
        worktree("/wt/local", {
          status: { upstream: null, ahead: 0, behind: 0, dirty: 0 },
          orca: null,
        }),
      ],
    });
    expect(
      result.worktrees.map(({ path, pr: n, why }) => ({ path, pr: n, why })),
    ).toEqual([
      {
        path: "/wt/with-pr",
        pr: 10,
        why: "1 dirty files, 2 unpushed, agent live",
      },
      { path: "/wt/local", pr: null, why: "no PR, no upstream" },
    ]);
  });
});

describe("factory-forbidden paths", () => {
  it.each([
    "implement/prompt.md",
    "implement-spec/build-prompt.md",
  ])("FACTORY_FORBIDDEN matches what %s forbids", (prompt) => {
    const text = readFileSync(
      new URL(`../../../.sandcastle/agent-workflows/${prompt}`, import.meta.url),
      "utf8",
    );
    const noEdits = text.match(/no edits to ([\s\S]+?`)\./)?.[1] ?? "";
    const untouched = [...text.matchAll(/Leave `([^`]+)` untouched/g)];
    const forbidden = [
      ...[...noEdits.matchAll(/`([^`]+)`/g)].map((m) => m[1]),
      ...untouched.map((m) => m[1]),
    ];
    expect(forbidden.toSorted()).toEqual(FACTORY_FORBIDDEN.toSorted());
  });
});

describe("parsers", () => {
  it("reads git worktree list --porcelain, first block as main", () => {
    const porcelain =
      "worktree /repo\nHEAD abc\nbranch refs/heads/main\n\nworktree /wt/x\nHEAD def\ndetached\n";
    expect(parseWorktrees(porcelain)).toEqual([
      { path: "/repo", branch: "main", isMain: true },
      { path: "/wt/x", branch: null, isMain: false },
    ]);
  });

  it("reads git status -sb", () => {
    expect(
      parseStatus("## a...origin/a [ahead 2, behind 1]\n M x\n?? y\n"),
    ).toEqual({
      upstream: "origin/a",
      ahead: 2,
      behind: 1,
      dirty: 2,
    });
    expect(parseStatus("## a\n")).toEqual({
      upstream: null,
      ahead: 0,
      behind: 0,
      dirty: 0,
    });
  });
});

describe("orcaInfo", () => {
  const agent = { agentType: "claude", state: "done", prompt: "x".repeat(200) };

  it("is live only with an open terminal and an agent in it, even one done and idle at its prompt", () => {
    const at = (liveTerminalCount: number, agents: OrcaWorktree["agents"]) =>
      orcaInfo({ path: "/wt", liveTerminalCount, agents })?.live;
    expect([at(1, [agent]), at(0, [agent]), at(1, [])]).toEqual([
      true,
      false,
      false,
    ]);
  });

  it("keeps the comment and a short line per agent", () => {
    const info = orcaInfo({
      path: "/wt",
      comment: "#3 local-worker",
      liveTerminalCount: 1,
      agents: [agent],
    });
    expect(info).toEqual({
      comment: "#3 local-worker",
      live: true,
      agents: [`claude done: ${"x".repeat(120)}`],
    });
  });
});
