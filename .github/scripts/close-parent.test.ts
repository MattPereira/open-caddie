import { describe, expect, it } from "vitest";
import {
  closeFinishedParents,
  isFinished,
  type Parent,
  type ParentGitHub,
} from "./close-parent";

const ignore = () => {};
const done = (number: number) => ({ number, closed: true, completed: true });
const notPlanned = (number: number) => ({
  number,
  closed: true,
  completed: false,
});
const open = (number: number) => ({ number, closed: false, completed: false });

function parent(overrides: Partial<Parent> = {}): Parent {
  return { number: 1, open: true, children: [done(2)], ...overrides };
}

describe("isFinished", () => {
  it.each([
    ["every child completed", parent({ children: [done(2), done(3)] }), true],
    [
      "one completed, the rest not planned",
      parent({ children: [done(2), notPlanned(3)] }),
      true,
    ],
    ["a child still open", parent({ children: [done(2), open(3)] }), false],
    [
      "every child not planned",
      parent({ children: [notPlanned(2), notPlanned(3)] }),
      false,
    ],
    ["no children", parent({ children: [] }), false],
    ["the parent already closed", parent({ open: false }), false],
  ])("%s: %s", (_, p, finished) => {
    expect(isFinished(p)).toBe(finished);
  });
});

function fakeGitHub(parents: Record<number, Parent>) {
  const closed: [number, number][] = [];
  const synced: number[] = [];
  const gh: ParentGitHub = {
    parentOf: async (issue) => {
      const found = Object.values(parents).find((p) =>
        p.children.some((c) => c.number === issue),
      );
      if (!found) return null;
      // A parent closed earlier in this run reads as closed.
      return {
        ...found,
        open: found.open && !closed.some(([n]) => n === found.number),
      };
    },
    close: async (p, lastChild) => {
      closed.push([p, lastChild]);
    },
    syncBoard: async (issue) => {
      synced.push(issue);
    },
  };
  return { gh, closed, synced };
}

describe("closeFinishedParents", () => {
  it("closes a parent when its last child closes, then syncs its card", async () => {
    const fake = fakeGitHub({ 1: parent({ children: [done(2), done(3)] }) });
    expect(await closeFinishedParents(3, fake.gh, ignore)).toEqual([1]);
    expect(fake.closed).toEqual([[1, 3]]);
    expect(fake.synced).toEqual([1]);
  });

  it("leaves a parent with an open child", async () => {
    const fake = fakeGitHub({ 1: parent({ children: [done(2), open(3)] }) });
    expect(await closeFinishedParents(2, fake.gh, ignore)).toEqual([]);
    expect(fake.synced).toEqual([]);
  });

  it("does nothing for an issue with no parent", async () => {
    const fake = fakeGitHub({});
    expect(await closeFinishedParents(9, fake.gh, ignore)).toEqual([]);
  });

  it("closes a grandparent its closed parent finishes", async () => {
    const fake = fakeGitHub({
      10: parent({ number: 10, children: [done(1), done(11)] }),
      1: parent({ children: [done(2)] }),
    });
    expect(await closeFinishedParents(2, fake.gh, ignore)).toEqual([1, 10]);
    expect(fake.closed).toEqual([
      [1, 2],
      [10, 1],
    ]);
  });

  it("stops at a grandparent with another open child", async () => {
    const fake = fakeGitHub({
      10: parent({ number: 10, children: [done(1), open(11)] }),
      1: parent({ children: [done(2)] }),
    });
    expect(await closeFinishedParents(2, fake.gh, ignore)).toEqual([1]);
  });
});
