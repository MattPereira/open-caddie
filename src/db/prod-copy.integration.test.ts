import { randomBytes } from "node:crypto";
import { realpathSync } from "node:fs";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";
import { afterAll, expect, it, vi } from "vitest";

import {
  dropWorktreeDatabase,
  ensureWorktreeDatabase,
} from "./local-databases";
import { exitUnlessProdCopyIsCurrent, prodCopyProblem } from "./prod-copy";

const NO_COPY = "There is no local copy of prod yet. Run `pnpm db:copy-prod`.";
const parsed = new URL(process.env.TEST_DATABASE_URL ?? "");
parsed.pathname = `/oc_dev_${randomBytes(8).toString("hex")}`;
const copyUrl = parsed.toString();

const onCopy = async (run: (client: Client) => Promise<unknown>) => {
  const client = new Client({ connectionString: copyUrl });
  await client.connect();
  try {
    await run(client);
  } finally {
    await client.end();
  }
};

afterAll(() => dropWorktreeDatabase(copyUrl, process.env), 60_000);

it("accepts only a copy with the branch's migrations, and changes nothing in it", async () => {
  expect(await prodCopyProblem(copyUrl)).toBe(NO_COPY);

  await ensureWorktreeDatabase(
    copyUrl,
    realpathSync(process.cwd()),
    process.env,
  );
  await onCopy((client) =>
    migrate(drizzle({ client }), { migrationsFolder: "src/db/migrations" }),
  );
  expect(await prodCopyProblem(copyUrl)).toBeUndefined();
  await expect(exitUnlessProdCopyIsCurrent(copyUrl)).resolves.toBeUndefined();

  await onCopy((client) =>
    client.query(
      "delete from drizzle.__drizzle_migrations where created_at = (select max(created_at) from drizzle.__drizzle_migrations)",
    ),
  );
  const isBehind = "The local copy of prod is behind this branch";
  expect(await prodCopyProblem(copyUrl)).toContain(isBehind);
  expect(await prodCopyProblem(copyUrl)).toContain(isBehind);
}, 60_000);

it("prints the message alone and exits 1, so a command shows no stack trace", async () => {
  const printed = vi.spyOn(console, "error").mockReturnValue();
  vi.spyOn(process, "exit").mockImplementation((code) => {
    throw new Error(`exited ${code}`);
  });
  const missing = new URL(copyUrl);
  missing.pathname = `/oc_dev_${randomBytes(8).toString("hex")}`;

  await expect(exitUnlessProdCopyIsCurrent(missing.toString())).rejects.toThrow(
    "exited 1",
  );
  expect(printed.mock.calls).toEqual([[NO_COPY]]);
});

it("lets a failure that isn't a mismatch keep its stack trace", async () => {
  await expect(
    exitUnlessProdCopyIsCurrent(
      "postgresql://postgres@127.0.0.1:1/open_caddie_prod",
    ),
  ).rejects.toThrow("ECONNREFUSED");
});
