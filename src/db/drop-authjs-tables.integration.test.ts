import { readFile } from "node:fs/promises";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { type Transaction } from "@/db";
import { rolledBack } from "@/test/db/rollback";

const dropAuthJsTables = readFile(
  new URL("./migrations/0036_drop_authjs_tables.sql", import.meta.url),
  "utf8",
);

async function runDrop(tx: Transaction) {
  await tx.execute(await dropAuthJsTables);
}

async function remainingAuthJsObjects(tx: Transaction) {
  const { rows } = await tx.execute<{ name: string }>(sql`
    SELECT table_name AS name FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name IN ('account', 'session', 'verificationToken')
    UNION ALL
    SELECT 'user.' || column_name FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'user'
      AND column_name = 'emailVerified'
  `);
  return rows.map((row) => row.name).sort();
}

async function recreateAuthJsObjects(tx: Transaction) {
  await tx.execute(sql`CREATE TABLE "account" ("userId" text)`);
  await tx.execute(sql`CREATE TABLE "session" ("userId" text)`);
  await tx.execute(sql`CREATE TABLE "verificationToken" ("token" text)`);
  await tx.execute(
    sql`ALTER TABLE "user" ADD COLUMN "emailVerified" timestamp`,
  );
}

describe("dropping the Auth.js tables and the old verified column", () => {
  it("leaves none of them in the migrated database", async () => {
    expect(await rolledBack(remainingAuthJsObjects)).toEqual([]);
  });

  it("drops each of the three tables and the column where they still exist", async () => {
    const [before, after] = await rolledBack(async (tx) => {
      await recreateAuthJsObjects(tx);
      const found = await remainingAuthJsObjects(tx);
      await runDrop(tx);
      return [found, await remainingAuthJsObjects(tx)];
    });

    expect(before).toEqual([
      "account",
      "session",
      "user.emailVerified",
      "verificationToken",
    ]);
    expect(after).toEqual([]);
  });

  it("runs again without failing once they are gone", async () => {
    const remaining = await rolledBack(async (tx) => {
      await runDrop(tx);
      await runDrop(tx);
      return remainingAuthJsObjects(tx);
    });

    expect(remaining).toEqual([]);
  });
});
