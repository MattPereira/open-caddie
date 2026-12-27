import { describe, expect, it } from "vitest";

import {
  checkoutComment,
  ownerComment,
  staleDatabases,
  type LocalDatabase,
} from "./local-databases";

const LIVE = { pid: 100, start: "5000" };
const DEAD = { pid: 200, start: "6000" };
const live = new Set([`${LIVE.pid}:${LIVE.start}`]);
const ownerAlive = (owner: { pid: number; start?: string }) =>
  live.has(`${owner.pid}:${owner.start}`);
const worktrees = new Set(["/work/open-caddie/kept"]);

const stale = (databases: LocalDatabase[]) =>
  staleDatabases(databases, { worktrees, ownerAlive });

const database = (
  name: string,
  comment: string | null,
  connections = 0,
): LocalDatabase => ({ name, comment, connections });

describe("staleDatabases", () => {
  it("drops a worktree's dev database once the worktree is gone", () => {
    expect(
      stale([
        database("oc_dev_aaa", checkoutComment("/work/open-caddie/gone")),
        database("oc_dev_bbb", checkoutComment("/work/open-caddie/kept")),
      ]),
    ).toEqual(["oc_dev_aaa"]);
  });

  it("drops a worktree's E2E database once the worktree is gone", () => {
    expect(
      stale([
        database("oc_e2e_aaa", checkoutComment("/work/open-caddie/gone")),
        database("oc_e2e_bbb", checkoutComment("/work/open-caddie/kept")),
        database("oc_e2e_ccc", null),
        database("open_caddie_e2e", checkoutComment("/work/open-caddie/gone")),
      ]),
    ).toEqual(["oc_e2e_aaa"]);
  });

  it("drops a test run's databases once the process that made them is gone", () => {
    expect(
      stale([
        database("oc_test_1a2b_template", ownerComment(DEAD)),
        database("oc_test_1a2b_w12", ownerComment(DEAD)),
        database("oc_test_2c3d_w1", ownerComment(LIVE)),
      ]),
    ).toEqual(["oc_test_1a2b_template", "oc_test_1a2b_w12"]);
  });

  it("treats a reused pid as a different process", () => {
    expect(
      stale([database("oc_test_3_w1", ownerComment({ pid: 100, start: "1" }))]),
    ).toEqual(["oc_test_3_w1"]);
  });

  it("keeps a worker's database it hasn't stamped yet while its run is alive", () => {
    expect(
      stale([
        database("oc_test_6a6a_template", ownerComment(LIVE)),
        database("oc_test_6a6a_w13", null),
        database("oc_test_7b7b_template", ownerComment(DEAD)),
        database("oc_test_7b7b_w13", null),
      ]),
    ).toEqual(["oc_test_7b7b_template", "oc_test_7b7b_w13"]);
  });

  it("keeps a database it hasn't stamped yet, since it may be mid-creation", () => {
    expect(
      stale([
        database("oc_test_4a4a_template", null),
        database("oc_test_4a4a_w1", null),
        database("oc_dev_ccc", null),
      ]),
    ).toEqual([]);
  });

  it("judges only test runs' databases when it doesn't know the live worktrees", () => {
    expect(
      staleDatabases(
        [
          database("oc_dev_aaa", checkoutComment("/work/open-caddie/gone")),
          database("oc_test_8c8c_w1", ownerComment(DEAD)),
        ],
        { ownerAlive },
      ),
    ).toEqual(["oc_test_8c8c_w1"]);
  });

  it("never drops a database with connections", () => {
    expect(
      stale([
        database("oc_test_5_w1", ownerComment(DEAD), 1),
        database("oc_dev_ddd", checkoutComment("/work/open-caddie/gone"), 2),
      ]),
    ).toEqual([]);
  });

  it("never touches databases it doesn't own", () => {
    expect(
      stale([
        database("open_caddie", null),
        database("open_caddie_prod", null),
        database("open_caddie_test", null),
        database("postgres", null),
        database("oc_testing", null),
        database("app_oc_test_ab12_w1", ownerComment(DEAD)),
        database("oc_test_ab12_w1_backup", ownerComment(DEAD)),
        database("app_oc_dev_ab12", checkoutComment("/work/open-caddie/gone")),
        database("oc_dev_ab12_old", checkoutComment("/work/open-caddie/gone")),
      ]),
    ).toEqual([]);
  });
});
