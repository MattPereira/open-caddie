import { readFile } from "node:fs/promises";
import { asc, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { players } from "@/db/schema";
import { auth } from "@/lib/auth/better-auth";
import { hasPlatformAdminRole } from "@/modules/players/server";
import { signedInAs, signedInPlayerId } from "@/test/fixtures/sign-in";

const EXPAND_COPY = "0037_admin_plugin_columns.sql";
const SWITCH_COPY = "0038_recopy_platform_admin_to_role.sql";
const COPIES = [EXPAND_COPY, SWITCH_COPY];

async function copyPlatformAdminToRole(file: string) {
  const migration = await readFile(
    new URL(`./migrations/${file}`, import.meta.url),
    "utf8",
  );
  const updates = migration
    .split("--> statement-breakpoint")
    .filter((statement) => statement.trim().startsWith("UPDATE"));
  let changed = 0;
  for (const update of updates) {
    changed += (await db.execute(update)).rowCount ?? 0;
  }
  return changed;
}

async function insertStoredBeforeTheSwitch(
  email: string,
  { platformAdmin, role }: { platformAdmin: boolean; role: string },
) {
  const id = crypto.randomUUID();
  await db.execute(sql`
    INSERT INTO "user" ("id", "email", "isPlatformAdmin", "role")
    VALUES (${id}, ${email}, ${platformAdmin}, ${role})
  `);
  return id;
}

async function storedRoles() {
  return db
    .select({ email: players.email, role: players.role })
    .from(players)
    .orderBy(asc(players.email));
}

describe.each(COPIES)("The admin role, copied by %s", (file) => {
  it("gives every Platform Admin the admin role and nobody else, changing nothing on a second run", async () => {
    await insertStoredBeforeTheSwitch("admin@example.com", {
      platformAdmin: true,
      role: "user",
    });
    await insertStoredBeforeTheSwitch("former@example.com", {
      platformAdmin: false,
      role: "admin",
    });
    await insertStoredBeforeTheSwitch("player@example.com", {
      platformAdmin: false,
      role: "user",
    });

    expect([
      await copyPlatformAdminToRole(file),
      await copyPlatformAdminToRole(file),
    ]).toEqual([2, 0]);

    expect(await storedRoles()).toEqual([
      { email: "admin@example.com", role: "admin" },
      { email: "former@example.com", role: "user" },
      { email: "player@example.com", role: "user" },
    ]);
  });
});

describe("A session signed in before the switch", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_SECRET", "test-secret");
  });

  it("still signs its Player in, and carries the admin role once the switch's copy ran", async () => {
    const playerId = await insertStoredBeforeTheSwitch("pat@example.com", {
      platformAdmin: true,
      role: "user",
    });
    const browser = await signedInAs(playerId);

    await copyPlatformAdminToRole(SWITCH_COPY);

    expect(await signedInPlayerId(browser)).toBe(playerId);
    const session = await auth.api.getSession({
      headers: browser.headers(),
      query: { disableCookieCache: true },
    });
    expect(session?.user).toMatchObject({ id: playerId, role: "admin" });
    expect(await hasPlatformAdminRole(playerId)).toBe(true);
  });
});
