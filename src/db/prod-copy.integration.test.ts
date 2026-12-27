import { randomBytes } from "node:crypto";
import { realpathSync } from "node:fs";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";
import { afterAll, expect, it } from "vitest";

import {
  dropWorktreeDatabase,
  ensureWorktreeDatabase,
} from "./local-databases";
import { requireCurrentProdCopy } from "./prod-copy";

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
  await expect(requireCurrentProdCopy(copyUrl)).rejects.toThrow(
    "There is no local copy of prod yet. Run `pnpm db:copy-prod`.",
  );

  await ensureWorktreeDatabase(
    copyUrl,
    realpathSync(process.cwd()),
    process.env,
  );
  await onCopy((client) =>
    migrate(drizzle({ client }), { migrationsFolder: "src/db/migrations" }),
  );
  await expect(requireCurrentProdCopy(copyUrl)).resolves.toBeUndefined();

  await onCopy((client) =>
    client.query(
      "delete from drizzle.__drizzle_migrations where created_at = (select max(created_at) from drizzle.__drizzle_migrations)",
    ),
  );
  const isBehind = "The local copy of prod is behind this branch";
  await expect(requireCurrentProdCopy(copyUrl)).rejects.toThrow(isBehind);
  await expect(requireCurrentProdCopy(copyUrl)).rejects.toThrow(isBehind);
}, 60_000);

it("reports a server it can't reach as that, not as a missing copy", async () => {
  await expect(
    requireCurrentProdCopy(
      "postgresql://postgres@127.0.0.1:1/open_caddie_prod",
    ),
  ).rejects.toThrow("ECONNREFUSED");
});
