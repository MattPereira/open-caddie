import { readFile } from "node:fs/promises";
import { asc } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { db } from "@/db";
import { players } from "@/db/schema";

const migration = readFile(
  new URL("./migrations/0037_admin_plugin_columns.sql", import.meta.url),
  "utf8",
);

async function copyPlatformAdminToRole() {
  const statements = (await migration).split("--> statement-breakpoint");
  const updates = statements.filter((statement) =>
    statement.trim().startsWith("UPDATE"),
  );
  let changed = 0;
  for (const update of updates) {
    changed += (await db.execute(update)).rowCount ?? 0;
  }
  return changed;
}

async function storedRoles() {
  return db
    .select({ email: players.email, role: players.role })
    .from(players)
    .orderBy(asc(players.email));
}

describe("The admin role, copied from isPlatformAdmin", () => {
  it("gives every Platform Admin the admin role and nobody else, changing nothing on a second run", async () => {
    await db.insert(players).values([
      { email: "admin@example.com", isPlatformAdmin: true },
      { email: "former@example.com", isPlatformAdmin: false, role: "admin" },
      { email: "player@example.com", isPlatformAdmin: false },
    ]);

    expect([
      await copyPlatformAdminToRole(),
      await copyPlatformAdminToRole(),
    ]).toEqual([2, 0]);

    expect(await storedRoles()).toEqual([
      { email: "admin@example.com", role: "admin" },
      { email: "former@example.com", role: "user" },
      { email: "player@example.com", role: "user" },
    ]);
  });
});
