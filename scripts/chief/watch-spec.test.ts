import { describe, expect, it } from "vitest";
import { filedTicket } from "../../.sandcastle/agent-workflows/implement-spec/filed-ticket";
import {
  findRunningSpec,
  GIVE_UP_AFTER_FAILURES,
  isMet,
  type Pull,
  type Spec,
  type SpecGitHub,
  type Ticket,
  ticketsAndChainSteps,
  watchSpec,
} from "./watch-spec";

const NOT_REMOTE = "**Not Remote AFK:** edits `.github/`.\n\n## What to build";

function chiefTicket(overrides: Partial<Ticket> = {}): Ticket {
  return {
    number: 11,
    title: "Wire the workflow",
    open: true,
    body: NOT_REMOTE,
    labels: ["ready-for-agent"],
    unmetBlockers: [],
    openPulls: [],
    ...overrides,
  };
}

function factoryTicket(overrides: Partial<Ticket> = {}): Ticket {
  return chiefTicket({
    number: 12,
    title: "Show the score",
    body: "## What to build",
    labels: ["agent:queued"],
    ...overrides,
  });
}

function pull(overrides: Partial<Pull> = {}): Pull {
  return {
    number: 21,
    title: "Show the score",
    head: "aaaaaaa",
    mergeable: "MERGEABLE",
    ...overrides,
  };
}

const running = (...tickets: Ticket[]): Spec => ({ open: true, tickets });
const closed: Spec = { open: false, tickets: [] };

async function watch(polls: (Spec | Error)[], known: string[] = []) {
  const queue = [...polls];
  const gh: SpecGitHub = {
    runningSpecs: async () => [10],
    readSpec: async () => {
      const next = queue.shift();
      if (!next) throw new Error("The test ran out of polls.");
      if (next instanceof Error) throw next;
      return next;
    },
  };
  const wake = await watchSpec(10, known, gh, {
    sleep: async () => {},
    log: () => {},
  });
  return { ...wake, pollsLeft: queue.length };
}

const FINISHED = { finished: true, needs: [], known: [], pollsLeft: 0 };

describe("a ticket the chief can start", () => {
  it("wakes the chief, naming the ticket and why the factory can't build it", async () => {
    expect(await watch([running(chiefTicket())])).toEqual({
      finished: false,
      needs: [
        {
          key: "start:11",
          text: "#11 can start: Wire the workflow (Not Remote AFK: edits `.github/`.)",
        },
      ],
      known: ["start:11"],
      pollsLeft: 0,
    });
  });

  it.each([
    ["has no Not Remote AFK line", { body: "## What to build" }],
    [
      "only mentions the line inside a sentence",
      { body: "Add a **Not Remote AFK:** line." },
    ],
    ["lacks ready-for-agent", { labels: ["ready-for-human"] }],
    ["is being built", { labels: ["ready-for-agent", "local-afk"] }],
    [
      "is still claimed by the build that hands it over",
      { labels: ["ready-for-agent", "agent:in-progress"] },
    ],
    ["has an unmet blocker", { unmetBlockers: [12] }],
    ["has an open PR", { openPulls: [pull()] }],
    ["is closed", { open: false }],
  ])("stays quiet when the ticket %s", async (_, overrides) => {
    expect(await watch([running(chiefTicket(overrides)), closed])).toEqual(
      FINISHED,
    );
  });

  it("wakes the chief once the last blocker closes", async () => {
    const { needs, pollsLeft } = await watch([
      running(chiefTicket({ unmetBlockers: [12] })),
      running(chiefTicket()),
    ]);
    expect(needs.map((need) => need.key)).toEqual(["start:11"]);
    expect(pollsLeft).toBe(0);
  });
});

describe("a breaking schema change", () => {
  const schemaTicket = (overrides: Partial<Ticket> = {}) =>
    chiefTicket({
      number: 14,
      title: "Drop the notes column",
      body: "**Breaking schema change:** drops `matches.notes`.\n\n## What",
      labels: ["ready-for-human"],
      ...overrides,
    });

  it("wakes the chief to draft its chain once the last blocker closes", async () => {
    const { needs, pollsLeft } = await watch([
      running(schemaTicket({ unmetBlockers: [12] })),
      running(schemaTicket()),
    ]);
    expect(needs).toEqual([
      {
        key: "chain:14",
        text: "#14 needs its expand-contract chain: Drop the notes column (Breaking schema change: drops `matches.notes`.)",
      },
    ]);
    expect(pollsLeft).toBe(0);
  });

  it.each([
    ["doesn't name the change", { body: "## What" }],
    ["lacks ready-for-human", { labels: ["ready-for-agent"] }],
    ["is closed", { open: false }],
  ])("stays quiet when the ticket %s", async (_, overrides) => {
    expect(await watch([running(schemaTicket(overrides)), closed])).toEqual(
      FINISHED,
    );
  });
});

describe("a ticket handed over when the spec is split", () => {
  it.each([
    ["remote-afk-limit" as const, "start:11"],
    ["breaking-schema-change" as const, "chain:11"],
  ])("wakes the chief as filed: %s", async (kind, key) => {
    const { label, body } = filedTicket({
      position: 1,
      title: "Any title",
      body: "## What",
      depends_on: [],
      hand_over: { kind, reason: "a reason." },
    });
    const { needs } = await watch([
      running(chiefTicket({ labels: ["spec:10", label], body })),
    ]);
    expect(needs.map((need) => need.key)).toEqual([key]);
  });
});

describe("ticketsAndChainSteps", () => {
  it("reads each ticket, followed by the steps of its chain", () => {
    const parent = {
      number: 14,
      title: "Drop the notes column",
      state: "OPEN" as const,
      body: "The parent.",
      labels: { nodes: [{ name: "ready-for-human" }] },
      blockedBy: {
        nodes: [
          { number: 1, state: "CLOSED" as const, stateReason: "COMPLETED" },
          { number: 2, state: "OPEN" as const, stateReason: null },
        ],
      },
      closedByPullRequestsReferences: { nodes: [] },
    };
    const pullNode = {
      title: "Stop reading notes",
      mergeable: "CONFLICTING" as const,
      headRefOid: "aaaaaaabbbbbbb",
    };
    const step = {
      ...parent,
      number: 31,
      title: "Contract",
      state: "CLOSED" as const,
      body: "The step.",
      labels: { nodes: [{ name: "agent:blocked" }] },
      blockedBy: { nodes: [] },
      closedByPullRequestsReferences: {
        nodes: [
          { ...pullNode, number: 21, state: "OPEN" as const },
          { ...pullNode, number: 22, state: "MERGED" as const },
        ],
      },
    };

    expect(
      ticketsAndChainSteps({
        state: "OPEN",
        subIssues: { nodes: [{ ...parent, subIssues: { nodes: [step] } }] },
      }),
    ).toEqual([
      {
        number: 14,
        title: "Drop the notes column",
        open: true,
        body: "The parent.",
        labels: ["ready-for-human"],
        unmetBlockers: [2],
        openPulls: [],
      },
      {
        number: 31,
        title: "Contract",
        open: false,
        body: "The step.",
        labels: ["agent:blocked"],
        unmetBlockers: [],
        openPulls: [
          {
            number: 21,
            title: "Stop reading notes",
            head: "aaaaaaa",
            mergeable: "CONFLICTING",
          },
        ],
      },
    ]);
  });
});

describe("isMet", () => {
  it.each([
    ["open", { state: "OPEN", stateReason: null }, false],
    ["reopened", { state: "OPEN", stateReason: "REOPENED" }, false],
    [
      "closed as completed",
      { state: "CLOSED", stateReason: "COMPLETED" },
      true,
    ],
    [
      "closed as not planned",
      { state: "CLOSED", stateReason: "NOT_PLANNED" },
      false,
    ],
  ])("a blocker that is %s", (_, blocker, met) => {
    expect(isMet(blocker)).toBe(met);
  });
});

describe("an agent:blocked ticket", () => {
  it("is reported as blocked, not as one the chief can start", async () => {
    const { needs } = await watch([
      running(chiefTicket({ labels: ["ready-for-agent", "agent:blocked"] })),
    ]);
    expect(needs.map((need) => need.key)).toEqual(["blocked:11"]);
  });

  it("wakes the chief", async () => {
    const { needs } = await watch([
      running(factoryTicket({ labels: ["agent:queued", "agent:blocked"] })),
    ]);
    expect(needs).toEqual([
      { key: "blocked:12", text: "#12 is agent:blocked: Show the score" },
    ]);
  });

  it("stays quiet once the ticket is closed", async () => {
    expect(
      await watch([
        running(factoryTicket({ open: false, labels: ["agent:blocked"] })),
        closed,
      ]),
    ).toEqual(FINISHED);
  });
});

describe("a conflicting PR", () => {
  const conflicting = pull({ mergeable: "CONFLICTING" });

  it("wakes the chief, naming the PR and its ticket", async () => {
    const { needs } = await watch([
      running(factoryTicket({ openPulls: [conflicting] })),
    ]);
    expect(needs).toEqual([
      {
        key: "conflict:21@aaaaaaa",
        text: "PR #21 for #12 conflicts with main: Show the score",
      },
    ]);
  });

  it("is reported once when it closes two tickets", async () => {
    const { needs } = await watch([
      running(
        factoryTicket({ openPulls: [conflicting] }),
        factoryTicket({ number: 13, openPulls: [conflicting] }),
      ),
    ]);
    expect(needs).toHaveLength(1);
  });

  it("stays quiet while GitHub hasn't worked out whether it merges", async () => {
    expect(
      await watch([
        running(factoryTicket({ openPulls: [pull({ mergeable: "UNKNOWN" })] })),
        closed,
      ]),
    ).toEqual(FINISHED);
  });

  it("isn't reported again when GitHub works it out afresh for the same commit", async () => {
    expect(
      await watch(
        [
          running(
            factoryTicket({ openPulls: [pull({ mergeable: "UNKNOWN" })] }),
          ),
          running(factoryTicket({ openPulls: [conflicting] })),
          closed,
        ],
        ["conflict:21@aaaaaaa"],
      ),
    ).toEqual(FINISHED);
  });

  it("is reported again when it conflicts after a rebase the check never saw merge cleanly", async () => {
    const { needs } = await watch(
      [
        running(
          factoryTicket({ openPulls: [{ ...conflicting, head: "bbbbbbb" }] }),
        ),
      ],
      ["conflict:21@aaaaaaa"],
    );
    expect(needs.map((need) => need.key)).toEqual(["conflict:21@bbbbbbb"]);
  });
});

describe("what the chief already knows", () => {
  const blocked = factoryTicket({ labels: ["agent:blocked"] });

  it("isn't reported again after a restart", async () => {
    const first = await watch([running(chiefTicket(), blocked)]);
    expect(
      await watch([running(chiefTicket(), blocked), closed], first.known),
    ).toEqual(FINISHED);
  });

  it("stays known when something new wakes the chief", async () => {
    const { needs, known } = await watch(
      [running(chiefTicket(), blocked)],
      ["start:11"],
    );
    expect(needs.map((need) => need.key)).toEqual(["blocked:12"]);
    expect(known).toEqual(["start:11", "blocked:12"]);
  });

  it("is reported again when it clears and comes back", async () => {
    const { needs, pollsLeft } = await watch(
      [running(blocked), running(factoryTicket()), running(blocked)],
      ["blocked:12"],
    );
    expect(needs.map((need) => need.key)).toEqual(["blocked:12"]);
    expect(pollsLeft).toBe(0);
  });
});

describe("a GitHub call that fails", () => {
  const failures = (count: number) =>
    Array.from({ length: count }, () => new Error("HTTP 502"));

  it("is retried, and keeps what the chief knows", async () => {
    expect(
      await watch(
        [
          ...failures(GIVE_UP_AFTER_FAILURES - 1),
          running(chiefTicket()),
          ...failures(GIVE_UP_AFTER_FAILURES - 1),
          closed,
        ],
        ["start:11"],
      ),
    ).toEqual(FINISHED);
  });

  it("ends the check with the error and the restart command when it keeps failing", async () => {
    await expect(
      watch(failures(GIVE_UP_AFTER_FAILURES), ["start:11"]),
    ).rejects.toThrow(
      /HTTP 502[\s\S]*node scripts\/chief\/watch-spec\.ts 10 --known start:11/,
    );
  });
});

describe("findRunningSpec", () => {
  const find = (answers: (number[] | Error)[]) => {
    const queue = [...answers];
    return findRunningSpec(
      {
        runningSpecs: async () => {
          const next = queue.shift() ?? new Error("Ran out of answers.");
          if (next instanceof Error) throw next;
          return next;
        },
      },
      { sleep: async () => {}, log: () => {} },
    );
  };

  it("finds the running spec, retrying a failed call", async () => {
    expect(await find([new Error("HTTP 502"), [10]])).toBe(10);
  });

  it("finds none when no spec is running", async () => {
    expect(await find([[]])).toBeNull();
  });

  it("asks for a number when two specs are running", async () => {
    await expect(find([[10, 30]])).rejects.toThrow(/#10, #30/);
  });
});
