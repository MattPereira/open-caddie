import { describe, expect, it } from "vitest";
import {
  buildRead,
  parseAssignments,
  positionMoves,
  resolveEdits,
  type Field,
  type RawIssue,
  type RawItem,
  type RawRead,
} from "./board";

const NOW = new Date("2026-12-07T00:00:00Z");

function item(n: number, over: Partial<RawItem> = {}): RawItem {
  return {
    id: `item-${n}`,
    content: { number: n, type: "Issue" },
    status: "Ready for Agent",
    ...over,
  };
}

function issue(n: number, over: Partial<RawIssue> = {}): RawIssue {
  return {
    number: n,
    title: `issue ${n}`,
    body: "",
    createdAt: "2026-12-01T00:00:00Z",
    labels: [],
    comments: [],
    ...over,
  };
}

function read(over: Partial<RawRead>) {
  return buildRead({ items: [], issues: [], merged: [], needsInfoLabelledAt: {}, ...over }, NOW);
}

describe("buildRead", () => {
  it("leaves out Done cards, pull requests and closed issues", () => {
    const { cards } = read({
      items: [
        item(1),
        item(2, { status: "Done" }),
        item(3, { content: { number: 3, type: "PullRequest" } }),
        item(4),
      ],
      issues: [issue(1), issue(2), issue(3)],
    });
    expect(cards.map((c) => c.n)).toEqual([1]);
  });

  it("carries the board fields, labels and age", () => {
    const [card] = read({
      items: [item(1, { lane: "Factory", priority: "P1", size: "S" })],
      issues: [issue(1, { labels: [{ name: "ready-for-agent" }] })],
    }).cards;
    expect(card).toMatchObject({
      n: 1,
      title: "issue 1",
      status: "Ready for Agent",
      lane: "Factory",
      priority: "P1",
      size: "S",
      labels: ["ready-for-agent"],
      ageDays: 6,
    });
  });

  it("marks missing board fields null", () => {
    const [card] = read({ items: [item(1)], issues: [issue(1)] }).cards;
    expect(card).toMatchObject({ lane: null, priority: null, size: null });
  });

  it("splits blockers into open and closed, and lists the open issues it blocks", () => {
    const [card] = read({
      items: [item(1)],
      issues: [
        issue(1, {
          blockedBy: { nodes: [{ number: 2, state: "OPEN" }, { number: 3, state: "CLOSED" }] },
          blocking: { nodes: [{ number: 4, state: "CLOSED" }, { number: 5, state: "OPEN" }] },
        }),
      ],
    }).cards;
    expect(card).toMatchObject({
      blockedBy: [2],
      closedBlockers: [3],
      blocking: [5],
    });
  });

  it("sorts by Priority, then Size smallest first, then oldest, unranked last", () => {
    const { cards } = read({
      items: [
        item(1),
        item(2, { priority: "P1", size: "L" }),
        item(3, { priority: "P1", size: "XS" }),
        item(4, { priority: "P0", size: "XL" }),
        item(5, { priority: "P1", size: "XS" }),
        item(6, { priority: "P1" }),
      ],
      issues: [
        issue(1),
        issue(2),
        issue(3, { createdAt: "2026-11-01T00:00:00Z" }),
        issue(4),
        issue(5, { createdAt: "2026-10-01T00:00:00Z" }),
        issue(6),
      ],
    });
    expect(cards.map((c) => c.n)).toEqual([4, 5, 3, 2, 6, 1]);
  });

  it("names the merged PR that closes a still-open issue", () => {
    const [card] = read({
      items: [item(1)],
      issues: [issue(1)],
      merged: [{ number: 9, title: "pr", closingIssuesReferences: [{ number: 1 }] }],
    }).cards;
    expect(card?.mergedBy).toBe(9);
  });

  it("counts a tracking issue's open checklist sub-issues", () => {
    const [card] = read({
      items: [item(1)],
      issues: [issue(1, { body: "- [ ] #2\n- [x] #3\n* [ ] #4" }), issue(2)],
    }).cards;
    expect(card?.checklist).toEqual({ total: 3, open: 1 });
  });

  it("leaves checklist off an issue that lists fewer than two", () => {
    const [card] = read({
      items: [item(1)],
      issues: [issue(1, { body: "- [ ] #2" })],
    }).cards;
    expect(card?.checklist).toBeUndefined();
  });

  it("keeps the last human comment and skips bots", () => {
    const [card] = read({
      items: [item(1)],
      issues: [
        issue(1, {
          comments: [
            { author: { login: "me" }, body: "human", createdAt: "2026-12-02T00:00:00Z" },
            { author: { login: "github-actions" }, body: "bot", createdAt: "2026-12-03T00:00:00Z" },
            { author: { login: "vercel[bot]" }, body: "bot", createdAt: "2026-12-04T00:00:00Z" },
          ],
        }),
      ],
    }).cards;
    expect(card?.lastComment).toBe("human");
  });

  it("marks a needs-info issue answered only by a human comment after the label", () => {
    const comment = (createdAt: string, login = "me") => ({
      author: { login },
      body: "",
      createdAt,
    });
    const needsInfo = [{ name: "needs-info" }];
    const { cards } = read({
      items: [item(1), item(2), item(3)],
      issues: [
        issue(1, { labels: needsInfo, comments: [comment("2026-12-05T00:00:00Z")] }),
        issue(2, { labels: needsInfo, comments: [comment("2026-12-03T00:00:00Z")] }),
        issue(3, {
          labels: needsInfo,
          comments: [comment("2026-12-05T00:00:00Z", "github-actions")],
        }),
      ],
      needsInfoLabelledAt: {
        1: "2026-12-04T00:00:00Z",
        2: "2026-12-04T00:00:00Z",
        3: "2026-12-04T00:00:00Z",
      },
    });
    expect(cards.map((c) => c.answered)).toEqual([true, false, false]);
  });

  it("lists recent merges with the issues they closed", () => {
    const { recentMerges } = read({
      merged: [{ number: 9, title: "pr", closingIssuesReferences: [{ number: 1 }] }],
    });
    expect(recentMerges).toEqual([{ n: 9, title: "pr", closes: [1] }]);
  });
});

describe("parseAssignments", () => {
  it("reads issue=values pairs", () => {
    expect(parseAssignments(["97=P1,S", "#101=xl"])).toEqual([
      { n: 97, values: ["P1", "S"] },
      { n: 101, values: ["XL"] },
    ]);
  });

  it("rejects a malformed pair", () => {
    expect(() => parseAssignments(["97"])).toThrow(/97/);
    expect(() => parseAssignments(["x=P1"])).toThrow(/x=P1/);
  });
});

describe("resolveEdits", () => {
  const fields: Field[] = [
    { id: "f-status", name: "Status", options: [{ id: "o-ready", name: "Ready for Agent" }] },
    {
      id: "f-priority",
      name: "Priority",
      options: [
        { id: "o-p0", name: "P0" },
        { id: "o-p1", name: "P1" },
      ],
    },
    {
      id: "f-size",
      name: "Size",
      options: [
        { id: "o-s", name: "S" },
        { id: "o-xl", name: "XL" },
      ],
    },
  ];
  const items = [item(97), item(101)];

  it("maps each value to its field and option", () => {
    expect(
      resolveEdits([{ n: 97, values: ["P1", "S"] }, { n: 101, values: ["XL"] }], fields, items),
    ).toEqual([
      { n: 97, itemId: "item-97", fieldId: "f-priority", optionId: "o-p1", value: "P1" },
      { n: 97, itemId: "item-97", fieldId: "f-size", optionId: "o-s", value: "S" },
      { n: 101, itemId: "item-101", fieldId: "f-size", optionId: "o-xl", value: "XL" },
    ]);
  });

  it("refuses a value outside Priority and Size", () => {
    expect(() =>
      resolveEdits([{ n: 97, values: ["Ready for Agent"] }], fields, items),
    ).toThrow(/Ready for Agent/);
  });

  it("refuses an issue that isn't on the board", () => {
    expect(() => resolveEdits([{ n: 5, values: ["P1"] }], fields, items)).toThrow(/#5/);
  });
});

describe("positionMoves", () => {
  const cards = (...ns: number[]) =>
    read({ items: ns.map((n) => item(n)), issues: ns.map((n) => issue(n)) }).cards;

  it("does nothing when the board already shows the queue order", () => {
    expect(positionMoves([item(1), item(2)], cards(1, 2))).toEqual([]);
  });

  it("moves every card after the one before it when the order differs", () => {
    expect(positionMoves([item(2), item(1)], cards(1, 2))).toEqual([
      { itemId: "item-1", afterId: null },
      { itemId: "item-2", afterId: "item-1" },
    ]);
  });

  it("ignores cards outside the queue, such as Done", () => {
    expect(positionMoves([item(1), item(9), item(2)], cards(1, 2))).toEqual([]);
  });
});
