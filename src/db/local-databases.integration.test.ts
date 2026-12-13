import { randomBytes } from "node:crypto";
import { realpathSync } from "node:fs";
import { Client } from "pg";
import { afterAll, expect, it } from "vitest";

import {
  checkoutComment,
  dropWorktreeDatabase,
  ensureWorktreeDatabase,
  listLocalDatabases,
} from "./local-databases";

const env = process.env;
const checkout = realpathSync(process.cwd());
const name = `oc_dev_${randomBytes(8).toString("hex")}`;
const parsed = new URL(env.TEST_DATABASE_URL ?? "");
parsed.pathname = `/${name}`;
const url = parsed.toString();
const find = async () =>
  (await listLocalDatabases(url, env)).find(
    (database) => database.name === name,
  );

afterAll(() => dropWorktreeDatabase(url, env), 60_000);

it("creates a worktree's database once, stamped with its checkout", async () => {
  expect(await ensureWorktreeDatabase(url, checkout, env)).toEqual({
    created: true,
  });
  expect(await ensureWorktreeDatabase(url, checkout, env)).toEqual({
    created: false,
  });
  expect(await find()).toEqual({
    name,
    comment: checkoutComment(checkout),
    connections: 0,
  });
});

it("drops a worktree's database even while something is connected", async () => {
  await ensureWorktreeDatabase(url, checkout, env);
  const devServer = new Client({ connectionString: url });
  await devServer.connect();
  devServer.on("error", () => {});
  try {
    expect((await find())?.connections).toBe(1);
    await dropWorktreeDatabase(url, env);
    expect(await find()).toBeUndefined();
  } finally {
    await devServer.end().catch(() => {});
  }
}, 60_000);

it("refuses a hosted database", async () => {
  await expect(
    ensureWorktreeDatabase(
      "postgresql://user:pw@ep-x.neon.tech/oc_dev_0",
      checkout,
      env,
    ),
  ).rejects.toThrow(/non-local/);
});
