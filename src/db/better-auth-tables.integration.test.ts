import { readFile } from "node:fs/promises";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { db, type Transaction } from "@/db";
import { authAccounts, users } from "@/db/schema";
import { rolledBack } from "@/test/db/rollback";
import { createFixtures } from "@/test/fixtures";

const statements = readFile(
  new URL("./migrations/0033_better_auth_tables.sql", import.meta.url),
  "utf8",
).then((sql) => sql.split("--> statement-breakpoint"));

async function statementWithLineStarting(prefix: string) {
  const statement = (await statements).find((s) =>
    s.split("\n").some((line) => line.startsWith(prefix)),
  );
  if (!statement)
    throw new Error(`No statement has a line starting with ${prefix}`);
  return statement;
}

async function runTwice<T>(
  prefix: string,
  read: (tx: Transaction) => Promise<T>,
) {
  const statement = await statementWithLineStarting(prefix);
  return rolledBack(async (tx) => {
    await tx.execute(statement);
    const first = await read(tx);
    await tx.execute(statement);
    return [first, await read(tx)];
  });
}

/* oxlint-disable local/player-domain-term */
describe("Better Auth tables migration", () => {
  const fixtures = createFixtures();

  it("copies a Player's Auth.js Google link into the new accounts table once, without its tokens", async () => {
    const player = await fixtures.player();
    const other = await fixtures.player();
    await db.execute(sql`
      INSERT INTO "account"
        ("userId", "type", "provider", "providerAccountId",
         "access_token", "refresh_token", "id_token")
      VALUES
        (${player.id}, 'oidc', 'google', 'google-123', 'access', 'refresh', 'id'),
        (${other.id}, 'oauth', 'github', 'github-456', NULL, NULL, NULL)
    `);

    const [first, copied] = await runTwice('INSERT INTO "auth_account"', (tx) =>
      tx.select().from(authAccounts),
    );

    expect(first).toHaveLength(1);
    expect(copied).toEqual(first);
    expect(copied[0]).toMatchObject({
      userId: player.id,
      providerId: "google",
      accountId: "google-123",
      accessToken: null,
      refreshToken: null,
      idToken: null,
    });
    expect(copied[0].id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
  });

  it("marks verified only the Players whose email Auth.js verified", async () => {
    const verified = await fixtures.player();
    const unverified = await fixtures.player();
    await db.execute(sql`
      UPDATE "user" SET "emailVerified" = '2025-01-01T00:00:00Z'
      WHERE "id" = ${verified.id}
    `);

    const runs = await runTwice('UPDATE "user"', (tx) =>
      tx
        .select({ id: users.id, isEmailVerified: users.isEmailVerified })
        .from(users),
    );

    for (const flags of runs) {
      const flagOf = (id: string) =>
        flags.find((row) => row.id === id)?.isEmailVerified;
      expect(flagOf(verified.id)).toBe(true);
      expect(flagOf(unverified.id)).toBe(false);
    }
  });
});
/* oxlint-enable local/player-domain-term */
