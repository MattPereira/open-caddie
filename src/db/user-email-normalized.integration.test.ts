import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

import { db } from "@/db";
import { users } from "@/db/schema";
import { hasPlayerWithEmail } from "@/modules/players/server";

const fix = readFile(
  new URL("./migrations/0034_lowercase_user_emails.sql", import.meta.url),
  "utf8",
);

async function runFix() {
  return (await db.execute(await fix)).rowCount ?? 0;
}

async function storedEmails() {
  const rows = await db.select({ email: users.email }).from(users);
  return rows.map((row) => row.email).sort();
}

describe("Player emails stored before writes normalised them", () => {
  it("trims and lowercases a stored email, so sign-in finds the Player, and changes nothing on a second run", async () => {
    await db
      .insert(users)
      .values({ email: "  Mixed.Case@Example.com ", firstName: "Old" });
    expect(await hasPlayerWithEmail("mixed.case@example.com")).toBe(false);

    expect([await runFix(), await runFix()]).toEqual([1, 0]);

    expect(await hasPlayerWithEmail("mixed.case@example.com")).toBe(true);
    expect(await storedEmails()).toEqual(["mixed.case@example.com"]);
  });

  it("leaves normalised and missing emails as they are", async () => {
    await db
      .insert(users)
      .values([{ email: "already@example.com" }, { email: null }]);

    expect(await runFix()).toBe(0);

    expect(await storedEmails()).toEqual(["already@example.com", null]);
  });
});
