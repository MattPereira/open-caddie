import { describe, expect, it } from "vitest";

import { worktreeDatabaseUrl, worktreeE2eDatabaseName } from "./env";

const SEED = "postgresql:///open_caddie?host=/var/run/postgresql";
const worktree = { path: "/work/orca/open-caddie/fix-login", linked: true };

describe("worktreeDatabaseUrl", () => {
  it("gives a linked worktree its own seed database, named by its path", () => {
    expect(worktreeDatabaseUrl(SEED, worktree)).toBe(
      "postgresql:///oc_dev_ee28cbc32dbf2ae7?host=/var/run/postgresql",
    );
  });

  it("gives different worktrees different databases", () => {
    const other = { ...worktree, path: "/work/orca/open-caddie/other" };
    expect(worktreeDatabaseUrl(SEED, other)).not.toBe(
      worktreeDatabaseUrl(SEED, worktree),
    );
  });

  it("keeps the shared seed in the main checkout", () => {
    expect(worktreeDatabaseUrl(SEED, { ...worktree, linked: false })).toBe(
      SEED,
    );
  });

  it("leaves the shared prod copy alone", () => {
    const prodCopy = "postgresql:///open_caddie_prod?host=/var/run/postgresql";
    expect(worktreeDatabaseUrl(prodCopy, worktree)).toBe(prodCopy);
  });

  it("leaves a hosted database alone", () => {
    const neon = "postgresql://user:pw@ep-x.neon.tech/open_caddie";
    expect(worktreeDatabaseUrl(neon, worktree)).toBe(neon);
  });

  it("swaps a localhost URL", () => {
    expect(
      worktreeDatabaseUrl("postgres://me@localhost:5432/open_caddie", worktree),
    ).toBe("postgres://me@localhost:5432/oc_dev_ee28cbc32dbf2ae7");
  });

  it("refuses socket vars, which pick the database by name and would keep the shared seed", () => {
    expect(() =>
      worktreeDatabaseUrl(SEED, worktree, {
        DATABASE_LOCAL_SOCKET: "/var/run/postgresql",
      }),
    ).toThrow(/DATABASE_LOCAL_SOCKET/);
  });

  it("is idempotent, so child commands that reload the env keep the name", () => {
    const once = worktreeDatabaseUrl(SEED, worktree);
    expect(worktreeDatabaseUrl(once, worktree)).toBe(once);
  });
});

describe("worktreeE2eDatabaseName", () => {
  it("gives each worktree an E2E database of its own, apart from its seed", () => {
    const names = [
      worktreeE2eDatabaseName("/work/a"),
      worktreeE2eDatabaseName("/work/b"),
    ];
    expect(names[0]).toMatch(/^oc_e2e_[a-f0-9]{16}$/);
    expect(names[1]).not.toBe(names[0]);
  });
});
