import { readFile } from "node:fs/promises";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { db } from "@/db";
import { accounts, authAccounts, users } from "@/db/schema";
import { createFixtures } from "@/test/fixtures";

const statements = readFile(
  new URL("./migrations/0033_better_auth_tables.sql", import.meta.url),
  "utf8",
).then((sql) => sql.split("--> statement-breakpoint"));

async function dataStatement(starts: string) {
  const statement = (await statements).find((s) =>
    s.split("\n").some((line) => line.startsWith(starts)),
  );
  if (!statement) throw new Error(`No statement starts with ${starts}`);
  return statement;
}

class Rollback extends Error {}

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function runTwice<T>(
  starts: string,
  read: (tx: Transaction) => Promise<T>,
) {
  const statement = await dataStatement(starts);
  const seen: T[] = [];
  await db
    .transaction(async (tx) => {
      await tx.execute(statement);
      seen.push(await read(tx));
      await tx.execute(statement);
      seen.push(await read(tx));
      throw new Rollback();
    })
    .catch((e: unknown) => {
      if (!(e instanceof Rollback)) throw e;
    });
  return seen;
}

/* oxlint-disable local/player-domain-term */
describe("Better Auth tables migration", () => {
  const fixtures = createFixtures();

  it("copies a Player's Auth.js Google link into the new accounts table once, without its tokens", async () => {
    const player = await fixtures.player();
    const other = await fixtures.player();
    await db.insert(accounts).values([
      {
        userId: player.id,
        type: "oidc",
        provider: "google",
        providerAccountId: "google-123",
        access_token: "access",
        refresh_token: "refresh",
        id_token: "id",
      },
      {
        userId: other.id,
        type: "oauth",
        provider: "github",
        providerAccountId: "github-456",
      },
    ]);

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
    await db
      .update(users)
      .set({ emailVerified: new Date("2025-01-01T00:00:00Z") })
      .where(eq(users.id, verified.id));

    const [, flags] = await runTwice('UPDATE "user"', (tx) =>
      tx
        .select({ id: users.id, isEmailVerified: users.isEmailVerified })
        .from(users),
    );

    const flagOf = (id: string) =>
      flags.find((row) => row.id === id)?.isEmailVerified;
    expect(flagOf(verified.id)).toBe(true);
    expect(flagOf(unverified.id)).toBe(false);
  });
});
/* oxlint-enable local/player-domain-term */
