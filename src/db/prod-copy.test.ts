import { describe, expect, it } from "vitest";

import { prodCopyMismatch } from "./prod-copy";

const first = { tag: "0000_first", when: 1000, hash: "aaa" };
const second = { tag: "0001_second", when: 2000, hash: "bbb" };
const third = { tag: "0002_third", when: 3000, hash: "ccc" };
const applied = (...migrations: { when: number; hash: string }[]) =>
  migrations.map(({ when, hash }) => ({ createdAt: when, hash }));

describe("prodCopyMismatch", () => {
  it("finds nothing when the copy has exactly the branch's migrations", () => {
    expect(
      prodCopyMismatch(applied(first, second), [first, second]),
    ).toBeUndefined();
  });

  it("says a copy missing the branch's migrations is behind, and that the refresh replaces it for every checkout", () => {
    expect(prodCopyMismatch(applied(first), [first, second, third])).toBe(
      "The local copy of prod is behind this branch: it lacks 0001_second, 0002_third. Run `pnpm db:copy-prod`, which replaces the copy for every checkout on this machine.",
    );
  });

  it("says a branch missing the copy's migrations is behind, and to rebase first", () => {
    expect(prodCopyMismatch(applied(first, second), [first])).toBe(
      "This branch is behind the local copy of prod: the copy has 1 migration this branch doesn't. Rebase onto origin/main. If it still doesn't match, run `pnpm db:copy-prod`, which replaces the copy for every checkout on this machine.",
    );
  });

  it("reports both sides when each has migrations the other lacks", () => {
    expect(prodCopyMismatch(applied(first, second), [first, third])).toBe(
      "The local copy of prod and this branch have different migrations: the copy lacks 0002_third; the copy has 1 migration this branch doesn't. Rebase onto origin/main, then run `pnpm db:copy-prod`, which replaces the copy for every checkout on this machine.",
    );
  });

  it("names a migration the copy ran in another version", () => {
    expect(
      prodCopyMismatch(applied(first, { ...second, hash: "edited" }), [
        first,
        second,
      ]),
    ).toBe(
      "The local copy of prod and this branch have different migrations: the copy ran another version of 0001_second. Rebase onto origin/main, then run `pnpm db:copy-prod`, which replaces the copy for every checkout on this machine. If it still ran another version of 0001_second, prod has run that migration: restore the file and put the change in a new one (`pnpm db:generate`).",
    );
  });

  it("says how to fix a migration that no refresh will run, because prod's newest is newer", () => {
    expect(
      prodCopyMismatch(applied(first, third), [first, second, third]),
    ).toBe(
      "The local copy of prod is behind this branch: it lacks 0001_second. Run `pnpm db:copy-prod`, which replaces the copy for every checkout on this machine. If it still lacks 0001_second, that migration is older than prod's newest, so it never runs: delete it and run `pnpm db:generate` again.",
    );
  });

  it("counts several migrations the branch lacks", () => {
    expect(prodCopyMismatch(applied(first, second, third), [first])).toContain(
      "the copy has 2 migrations this branch doesn't",
    );
  });

  it("lists every migration on each side", () => {
    const fourth = { tag: "0003_fourth", when: 4000, hash: "ddd" };
    expect(
      prodCopyMismatch(
        applied({ ...first, hash: "x" }, { ...second, hash: "y" }),
        [first, second, third, fourth],
      ),
    ).toContain(
      "the copy lacks 0002_third, 0003_fourth; the copy ran another version of 0000_first, 0001_second.",
    );
  });
});
