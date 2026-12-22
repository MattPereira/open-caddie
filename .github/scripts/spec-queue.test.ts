import { describe, expect, it } from "vitest";
import {
  nextAction,
  type QueueGitHub,
  type Spec,
  type Ticket,
  type Wake,
  wakeFrom,
} from "./spec-queue";

const SPEC = 100;

function ticket(number: number, overrides: Partial<Ticket> = {}): Ticket {
  return {
    number,
    open: true,
    completed: false,
    labels: ["spec:100", "agent:queued"],
    openPulls: [],
    dependencies: [],
    ...overrides,
  };
}

const waitingOn = { number: 1, open: true, completed: false };
const completed = { number: 1, open: false, completed: true };
const notPlanned = { number: 1, open: false, completed: false };

function spec(tickets: Ticket[], overrides: Partial<Spec> = {}): Spec {
  return {
    number: SPEC,
    open: true,
    labels: ["agent:implement-spec"],
    tickets,
    ...overrides,
  };
}

function fakeGitHub(...specs: Spec[]): QueueGitHub {
  return {
    labelledSpec: async () =>
      specs.find((s) => s.open && s.labels.includes("agent:implement-spec"))
        ?.number ?? null,
    parentOf: async (issue) =>
      specs.find((s) => s.tickets.some((t) => t.number === issue))?.number ??
      null,
    readSpec: async (number) => {
      const found = specs.find((s) => s.number === number);
      if (!found) throw new Error(`No issue #${number}.`);
      return found;
    },
  };
}

async function decide(queue: Spec, wake: Wake = { spec: SPEC }) {
  const lines: string[] = [];
  const action = await nextAction(wake, fakeGitHub(queue), (line) =>
    lines.push(line),
  );
  return {
    action,
    warnings: lines.filter((l) => l.startsWith("::warning::")),
    notices: lines.filter((l) => l.startsWith("::notice::")),
  };
}

const build = (number: number) => ({
  mode: "implement",
  spec: SPEC,
  ticket: number,
});
const idle = { mode: "idle" };

describe("nextAction", () => {
  it("splits a spec that has no tickets", async () => {
    const { action } = await decide(spec([]));
    expect(action).toEqual({ mode: "decompose", spec: SPEC });
  });

  it("does nothing for a spec whose tickets are all closed", async () => {
    const done = ticket(1, { open: false, completed: true });
    const { action } = await decide(spec([done]));
    expect(action).toEqual(idle);
  });

  it.each([[[]], [[ticket(1)]]])(
    "does nothing for a closed spec",
    async (tickets) => {
      const { action } = await decide(spec(tickets, { open: false }));
      expect(action).toEqual(idle);
    },
  );

  it("builds the first ticket that can start, in the spec's own order", async () => {
    const { action } = await decide(spec([ticket(3), ticket(2)]));
    expect(action).toEqual(build(3));
  });

  it("holds a dependent back while its dependency is open", async () => {
    const { action, warnings } = await decide(
      spec([
        ticket(1, { labels: ["spec:100", "agent:in-progress"] }),
        ticket(2, { dependencies: [waitingOn] }),
      ]),
    );
    expect(action).toEqual(idle);
    expect(warnings).toEqual([]);
  });

  it("holds a dependent back while its dependency's PR is open", async () => {
    const { action } = await decide(
      spec([
        ticket(1, { labels: ["spec:100"], openPulls: [50] }),
        ticket(2, { dependencies: [waitingOn] }),
      ]),
    );
    expect(action).toEqual(idle);
  });

  it("starts a dependent once its dependency closes as completed", async () => {
    const { action } = await decide(
      spec([
        ticket(1, { open: false, completed: true }),
        ticket(2, { dependencies: [completed] }),
      ]),
    );
    expect(action).toEqual(build(2));
  });

  it("holds a dependent back until every dependency is completed", async () => {
    const { action } = await decide(
      spec([
        ticket(2, {
          dependencies: [completed, { ...waitingOn, number: 9 }],
        }),
      ]),
    );
    expect(action).toEqual(idle);
  });

  it("warns, and starts no dependent, when a dependency closed as not planned", async () => {
    const { action, warnings } = await decide(
      spec([
        ticket(1, { open: false }),
        ticket(2, { dependencies: [notPlanned] }),
      ]),
    );
    expect(action).toEqual(idle);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("#2");
    expect(warnings[0]).toContain("#1");
  });

  it("still warns about a stuck dependent when another ticket starts", async () => {
    const { action, warnings } = await decide(
      spec([ticket(3), ticket(2, { dependencies: [notPlanned] })]),
    );
    expect(action).toEqual(build(3));
    expect(warnings).toHaveLength(1);
  });

  it("doesn't warn about a dependent that is itself closed", async () => {
    const { warnings } = await decide(
      spec([ticket(2, { open: false, dependencies: [notPlanned] })]),
    );
    expect(warnings).toEqual([]);
  });

  it("names the parked tickets, and only those", async () => {
    const parked = { labels: ["agent:queued", "agent:blocked"] };
    const { notices } = await decide(
      spec([ticket(1, parked), ticket(2), ticket(3, parked)]),
    );
    expect(notices).toHaveLength(1);
    expect(notices[0]).toContain("#1, #3.");
    expect((await decide(spec([ticket(2)]))).notices).toEqual([]);
  });

  it.each<[string, Partial<Ticket>]>([
    ["is blocked", { labels: ["agent:queued", "agent:blocked"] }],
    ["is claimed", { labels: ["agent:in-progress"] }],
    ["has an open PR", { openPulls: [50] }],
    ["lacks agent:queued", { labels: ["spec:100", "ready-for-agent"] }],
    ["is closed", { open: false, completed: true }],
  ])("passes over a ticket that %s", async (_, overrides) => {
    const skipped = ticket(1, overrides);
    expect((await decide(spec([skipped]))).action).toEqual(idle);
    expect((await decide(spec([skipped, ticket(2)]))).action).toEqual(build(2));
  });

  it("does nothing on the clock when no spec is labelled", async () => {
    const { action } = await decide(spec([ticket(1)], { labels: [] }), "clock");
    expect(action).toEqual(idle);
  });

  it("works the labelled spec on the clock", async () => {
    const { action } = await decide(spec([ticket(1)]), "clock");
    expect(action).toEqual(build(1));
  });

  it("starts what a closed ticket unblocked", async () => {
    const { action } = await decide(
      spec([
        ticket(1, { open: false, completed: true }),
        ticket(2, { dependencies: [completed] }),
      ]),
      { closed: 1 },
    );
    expect(action).toEqual(build(2));
  });

  it("starts nothing when the closed issue has no parent", async () => {
    const { action } = await decide(spec([ticket(1)]), { closed: 7 });
    expect(action).toEqual(idle);
  });

  it("starts nothing when the closed issue's parent isn't a running spec", async () => {
    const parent = spec([ticket(1, { open: false }), ticket(2)], {
      labels: ["ready-for-agent"],
    });
    const { action } = await decide(parent, { closed: 1 });
    expect(action).toEqual(idle);
  });
});

describe("wakeFrom", () => {
  it.each([
    [{ CLOSED_ISSUE: "7", REQUESTED_SPEC: "" }, { closed: 7 }],
    [{ CLOSED_ISSUE: "", REQUESTED_SPEC: "100" }, { spec: 100 }],
    [{ CLOSED_ISSUE: "", REQUESTED_SPEC: "" }, "clock"],
  ])("%o", (env, wake) => {
    expect(wakeFrom(env)).toEqual(wake);
  });

  it.each(["#100", "100x"])("rejects %s as a spec number", (value) => {
    expect(() => wakeFrom({ REQUESTED_SPEC: value })).toThrow(
      "REQUESTED_SPEC must be a number",
    );
  });
});
