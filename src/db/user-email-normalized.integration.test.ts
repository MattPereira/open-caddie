import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

import { db } from "@/db";
import { players } from "@/db/schema";
import { hasPlayerWithEmail } from "@/modules/players/server";

const lowercaseEmailsSql = readFile(
  new URL("./migrations/0034_lowercase_user_emails.sql", import.meta.url),
  "utf8",
);

async function lowercaseEmails() {
  return (await db.execute(await lowercaseEmailsSql)).rowCount ?? 0;
}

async function storedEmails() {
  const rows = await db.select({ email: players.email }).from(players);
  return rows.map((row) => row.email).sort();
}

describe("Player emails stored before writes normalised them", () => {
  it("trims and lowercases a stored email, so sign-in finds the Player, and changes nothing on a second run", async () => {
    await db
      .insert(players)
      .values({ email: "  Mixed.Case@Example.com ", firstName: "Old" });
    expect(await hasPlayerWithEmail("mixed.case@example.com")).toBe(false);

    expect([await lowercaseEmails(), await lowercaseEmails()]).toEqual([1, 0]);

    expect(await hasPlayerWithEmail("mixed.case@example.com")).toBe(true);
    expect(await storedEmails()).toEqual(["mixed.case@example.com"]);
  });

  it("leaves normalised and missing emails as they are", async () => {
    await db
      .insert(players)
      .values([{ email: "already@example.com" }, { email: null }]);

    expect(await lowercaseEmails()).toBe(0);

    expect(await storedEmails()).toEqual(["already@example.com", null]);
  });
});
