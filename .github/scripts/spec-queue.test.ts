import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  nextAction,
  type QueueGitHub,
  type Spec,
  type Ticket,
  ticketBuiltBy,
  type Wake,
  wakeFrom,
  workQueue,
} from "./spec-queue";

const SPEC = 100;
const NOW = new Date("2026-12-01T12:00:00Z");
const minutesAgo = (minutes: number) =>
  new Date(NOW.getTime() - minutes * 60_000);

function ticket(number: number, overrides: Partial<Ticket> = {}): Ticket {
  return {
    number,
    open: true,
    completed: false,
    labels: ["spec:100", "agent:queued"],
    openPulls: [],
    dependencies: [],
    claimedAt: null,
    ...overrides,
  };
}

function claimed(number: number, overrides: Partial<Ticket> = {}): Ticket {
  return ticket(number, {
    labels: ["spec:100", "agent:in-progress"],
    claimedAt: minutesAgo(30),
    ...overrides,
  });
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

interface Fake extends QueueGitHub {
  building: number[];
  comments: { issue: number; body: string }[];
}

function fakeGitHub(
  specs: Spec[],
  { building = [] as number[], failing = [] as number[] } = {},
): Fake {
  const ticketNumbered = (number: number) => {
    const found = specs
      .flatMap((s) => s.tickets)
      .find((t) => t.number === number);
    if (!found) throw new Error(`No issue #${number}.`);
    return found;
  };
  const fake: Fake = {
    building: [...building],
    comments: [],
    labelledSpec: async () =>
      specs.find((s) => s.open && s.labels.includes("agent:implement-spec"))
        ?.number ?? null,
    parentOf: async (issue) =>
      specs.find((s) => s.tickets.some((t) => t.number === issue))?.number ??
      null,
    readSpec: async (number) => {
      const found = specs.find((s) => s.number === number);
      if (!found) throw new Error(`No issue #${number}.`);
      return structuredClone(found);
    },
    ticketsBuilding: async () => [...fake.building],
    relabel: async (number, { add, remove }) => {
      const found = ticketNumbered(number);
      found.labels = [
        ...found.labels.filter((label) => !remove.includes(label)),
        ...add.filter((label) => !found.labels.includes(label)),
      ];
      if (add.includes("agent:in-progress")) found.claimedAt = NOW;
    },
    startBuild: async (_, number) => {
      if (failing.includes(number)) throw new Error("GitHub said no.");
      if (!ticketNumbered(number).labels.includes("agent:in-progress"))
        throw new Error(`#${number} was started before it was claimed.`);
      fake.building.push(number);
    },
    comment: async (issue, body) => {
      fake.comments.push({ issue, body });
    },
  };
  return fake;
}

async function decide(
  queue: Spec,
  {
    wake = { spec: SPEC },
    building = [],
  }: { wake?: Wake; building?: number[] } = {},
) {
  const lines: string[] = [];
  const action = await nextAction(
    wake,
    fakeGitHub([queue], { building }),
    NOW,
    (line) => lines.push(line),
  );
  return {
    action,
    warnings: lines.filter((l) => l.startsWith("::warning::")),
    notices: lines.filter((l) => l.startsWith("::notice::")),
  };
}

const build = (...start: number[]) => ({
  mode: "build",
  spec: SPEC,
  start,
  park: [],
  release: [],
});
const park = (...tickets: number[]) => ({ ...build(), park: tickets });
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

  it("starts every independent ticket together, in the spec's own order", async () => {
    const numbers = [3, 1, 2, 4, 5, 6, 7, 8];
    const { action } = await decide(spec(numbers.map((n) => ticket(n))));
    expect(action).toEqual(build(...numbers));
  });

  it("starts new tickets however many builds are running", async () => {
    const { action } = await decide(
      spec([
        claimed(1),
        claimed(2),
        claimed(3),
        claimed(4),
        ticket(5),
        ticket(6),
      ]),
      { building: [1, 2, 3, 4] },
    );
    expect(action).toEqual(build(5, 6));
  });

  it("doesn't start a dependent beside its dependency", async () => {
    const { action } = await decide(
      spec([ticket(1), ticket(2, { dependencies: [waitingOn] }), ticket(3)]),
    );
    expect(action).toEqual(build(1, 3));
  });

  it("parks a ticket whose build died, and not one still building", async () => {
    const { action } = await decide(spec([claimed(1), claimed(2), ticket(3)]), {
      building: [1],
    });
    expect(action).toEqual({ ...build(3), park: [2] });
  });

  it("parks a dead build's ticket when nothing else can start", async () => {
    const { action } = await decide(spec([claimed(1)]));
    expect(action).toEqual(park(1));
  });

  it("parks a claimed ticket whose claim has no date", async () => {
    const { action } = await decide(spec([claimed(1, { claimedAt: null })]));
    expect(action).toEqual(park(1));
  });

  it.each([
    [9, idle],
    [10, park(1)],
  ])(
    "gives a new claim 10 minutes for its run to show up (%i)",
    async (age, expected) => {
      const { action } = await decide(
        spec([claimed(1, { claimedAt: minutesAgo(age) })]),
      );
      expect(action).toEqual(expected);
    },
  );

  it("leaves a dead build's ticket alone when it is closed", async () => {
    const dead = claimed(1, { open: false, completed: true });
    const { action } = await decide(spec([dead, ticket(2)]));
    expect(action).toEqual(build(2));
  });

  it("releases, and doesn't park, a ticket whose build died after opening its PR", async () => {
    const { action } = await decide(
      spec([claimed(1, { openPulls: [50] }), ticket(2)]),
    );
    expect(action).toEqual({ ...build(2), release: [1] });
  });

  it("doesn't park a ticket whose build finishes while the queue is read", async () => {
    const gh = fakeGitHub([spec([claimed(1)])], { building: [1] });
    const { readSpec } = gh;
    gh.readSpec = async (number) => {
      const read = await readSpec(number);
      gh.building = [];
      return read;
    };
    const action = await nextAction({ spec: SPEC }, gh, NOW, () => {});
    expect(action).toEqual(idle);
  });

  it("warns about a ticket no label puts in anyone's hands", async () => {
    const { warnings } = await decide(
      spec([
        ticket(1),
        ticket(2, { labels: ["spec:100"] }),
        ticket(3, { labels: [] }),
        ticket(4, { labels: ["spec:100"], openPulls: [50] }),
        ticket(5, { labels: ["spec:100"], open: false }),
        ticket(6, { labels: ["spec:100", "ready-for-agent"] }),
      ]),
    );
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("#2, #3 ");
  });

  it("holds a dependent back while its dependency is open", async () => {
    const { action, warnings } = await decide(
      spec([claimed(1), ticket(2, { dependencies: [waitingOn] })]),
      { building: [1] },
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
    [
      "is claimed",
      {
        labels: ["agent:queued", "agent:in-progress"],
        claimedAt: minutesAgo(1),
      },
    ],
    ["has an open PR", { openPulls: [50] }],
    ["lacks agent:queued", { labels: ["spec:100", "ready-for-agent"] }],
    [
      "is the Chief of Staff's, though still queued",
      { labels: ["agent:queued", "ready-for-agent"] },
    ],
    [
      "is the human's, though still queued",
      { labels: ["agent:queued", "ready-for-human"] },
    ],
    ["is closed", { open: false, completed: true }],
  ])("passes over a ticket that %s", async (_, overrides) => {
    const skipped = ticket(1, overrides);
    expect((await decide(spec([skipped]))).action).toEqual(idle);
    expect((await decide(spec([skipped, ticket(2)]))).action).toEqual(build(2));
  });

  describe.each([
    ["the Chief of Staff's", "ready-for-agent"],
    ["the human's", "ready-for-human"],
  ])("a ticket that is %s", (_, label) => {
    const labels = ["spec:100", label];

    it("is never started or parked, while unrelated tickets keep going", async () => {
      const { action, warnings } = await decide(
        spec([
          ticket(1, { labels }),
          ticket(2, { labels, claimedAt: minutesAgo(30) }),
          ticket(3, { dependencies: [waitingOn] }),
          ticket(4),
        ]),
      );
      expect(action).toEqual(build(4));
      expect(warnings).toEqual([]);
    });

    it("starts its dependents once it closes as completed", async () => {
      const { action } = await decide(
        spec([
          ticket(1, { labels, open: false, completed: true }),
          ticket(2, { dependencies: [completed] }),
        ]),
        { wake: { closed: 1 } },
      );
      expect(action).toEqual(build(2));
    });
  });

  it("does nothing on the clock when no spec is labelled", async () => {
    const { action } = await decide(spec([ticket(1)], { labels: [] }), {
      wake: "clock",
    });
    expect(action).toEqual(idle);
  });

  it("works the labelled spec on the clock", async () => {
    const { action } = await decide(spec([ticket(1)]), { wake: "clock" });
    expect(action).toEqual(build(1));
  });

  it("starts what a closed ticket unblocked", async () => {
    const { action } = await decide(
      spec([
        ticket(1, { open: false, completed: true }),
        ticket(2, { dependencies: [completed] }),
      ]),
      { wake: { closed: 1 } },
    );
    expect(action).toEqual(build(2));
  });

  it("starts nothing when the closed issue has no parent", async () => {
    const { action } = await decide(spec([ticket(1)]), { wake: { closed: 7 } });
    expect(action).toEqual(idle);
  });

  it("starts nothing when the closed issue's parent isn't a running spec", async () => {
    const parent = spec([ticket(1, { open: false }), ticket(2)], {
      labels: ["ready-for-agent"],
    });
    const { action } = await decide(parent, { wake: { closed: 1 } });
    expect(action).toEqual(idle);
  });
});

describe("workQueue", () => {
  const work = (gh: QueueGitHub) =>
    workQueue({ spec: SPEC }, gh, NOW, () => {});

  it("claims each ticket it starts", async () => {
    const queue = spec([ticket(1), ticket(2)]);
    const gh = fakeGitHub([queue]);
    expect(await work(gh)).toEqual(build(1, 2));
    expect(gh.building).toEqual([1, 2]);
    expect(queue.tickets.map((t) => t.labels)).toEqual([
      ["spec:100", "agent:in-progress"],
      ["spec:100", "agent:in-progress"],
    ]);
  });

  it("never builds a ticket twice when woken again", async () => {
    const queue = spec([ticket(1), ticket(2)]);
    const gh = fakeGitHub([queue]);
    await work(gh);
    expect(await work(gh)).toEqual(idle);
    expect(gh.building).toEqual([1, 2]);
  });

  it("puts a ticket whose build didn't start back in the queue, starts the rest, and fails", async () => {
    const queue = spec([ticket(1), ticket(2)]);
    const gh = fakeGitHub([queue], { failing: [1] });
    await expect(work(gh)).rejects.toThrow("#1");
    expect(gh.building).toEqual([2]);
    expect(queue.tickets[0].labels).toEqual(["spec:100", "agent:queued"]);
    expect(await nextAction({ spec: SPEC }, gh, NOW, () => {})).toEqual(
      build(1),
    );
  });

  it("parks a dead build's ticket, says how to retry, and starts it once agent:blocked comes off", async () => {
    const queue = spec([claimed(1)]);
    const gh = fakeGitHub([queue]);
    await work(gh);
    expect(gh.building).toEqual([]);
    expect(queue.tickets[0].labels).toEqual([
      "spec:100",
      "agent:blocked",
      "agent:queued",
    ]);
    expect(gh.comments).toHaveLength(1);
    expect(gh.comments[0].issue).toBe(1);
    expect(gh.comments[0].body).toContain("Take `agent:blocked` off");
    expect(gh.comments[0].body).toContain("<!-- factory:status -->");

    queue.tickets[0].labels = ["spec:100", "agent:queued"];
    expect(await work(gh)).toEqual(build(1));
  });

  it("takes the claim off a dead build's ticket that has a PR, and says how to get it reviewed", async () => {
    const queue = spec([claimed(1, { openPulls: [50] })]);
    const gh = fakeGitHub([queue]);
    await work(gh);
    expect(queue.tickets[0].labels).toEqual(["spec:100"]);
    expect(gh.comments[0].body).toContain("add `agent:review` to it");
  });

  it("still starts tickets when parking one fails", async () => {
    const gh = fakeGitHub([spec([claimed(1), ticket(2)])]);
    gh.comment = async () => {
      throw new Error("GitHub said no.");
    };
    await expect(work(gh)).rejects.toThrow("#1");
    expect(gh.building).toEqual([2]);
  });

  it("touches nothing when the spec still has to be split", async () => {
    const gh = fakeGitHub([spec([])]);
    expect(await work(gh)).toEqual({ mode: "decompose", spec: SPEC });
    expect(gh.building).toEqual([]);
  });
});

describe("ticketBuiltBy", () => {
  it("reads the ticket from the name the workflow gives a build run", () => {
    const workflow = readFileSync(
      fileURLToPath(
        new URL("../workflows/agent-implement-spec.yml", import.meta.url),
      ),
      "utf8",
    );
    const format = /^run-name: .*format\('([^']+)'/m.exec(workflow)?.[1] ?? "";
    const title = format.replace("{0}", "12").replace("{1}", "100");
    expect(ticketBuiltBy(title)).toBe(12);
  });

  it.each(["Agent — Implement A Spec", "Fix: Build #12 of spec #100"])(
    "finds no ticket in another run's name: %s",
    (title) => {
      expect(ticketBuiltBy(title)).toBeNull();
    },
  );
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
