import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { users, verificationTokens } from "@/db/schema";
import { createFirstPlatformAdmin } from "@/modules/players/server";
import { createSignInLink, createSignInLinkForEmail } from "./sign-in-link";

const ORIGIN = "http://localhost:3000";
const DAY_MS = 24 * 60 * 60 * 1000;

// Raw insert: the players entry points require an email, and a legacy Player
// without one is a case createSignInLink must refuse.
async function insertPlayer(email: string | null) {
  const [player] = await db
    .insert(users)
    .values({ email, firstName: "Pat", lastName: "Player" })
    .returning({ id: users.id });
  return player.id;
}

function linkOf(result: Awaited<ReturnType<typeof createSignInLink>>) {
  if (!result.ok) throw new Error(result.error);
  return new URL(result.url);
}

describe("createSignInLinkForEmail", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_SECRET", "test-secret");
  });

  it("links a Player's email to the email sign-in callback", async () => {
    await createFirstPlatformAdmin({
      email: "admin@example.com",
      firstName: "Pat",
      lastName: "Admin",
    });

    const url = linkOf(
      await createSignInLinkForEmail({
        email: " Admin@Example.com ",
        origin: ORIGIN,
      }),
    );

    expect(url.origin).toBe(ORIGIN);
    expect(url.pathname).toBe("/api/auth/callback/resend");
    expect(url.searchParams.get("email")).toBe("admin@example.com");
    expect(url.searchParams.get("token")).toMatch(/^[0-9a-f]{32}$/);
  });

  it("refuses an email no Player has", async () => {
    const result = await createSignInLinkForEmail({
      email: " Nobody@Example.com ",
      origin: ORIGIN,
    });

    expect(result).toEqual({
      ok: false,
      error: "No Player has the email nobody@example.com.",
    });
  });
});

describe("createSignInLink", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_SECRET", "test-secret");
  });

  it("stores the token as Auth.js hashes it, valid for a day", async () => {
    const playerId = await insertPlayer(" Pat@Example.com ");
    const before = Date.now();

    const url = linkOf(await createSignInLink({ playerId, origin: ORIGIN }));

    const token = url.searchParams.get("token");
    expect(url.searchParams.get("email")).toBe("pat@example.com");
    const [stored] = await db
      .select()
      .from(verificationTokens)
      .where(eq(verificationTokens.identifier, "pat@example.com"));
    expect(stored.token).toBe(
      createHash("sha256").update(`${token}test-secret`).digest("hex"),
    );
    expect(stored.expires.getTime()).toBeGreaterThanOrEqual(before + DAY_MS);
    expect(stored.expires.getTime()).toBeLessThanOrEqual(Date.now() + DAY_MS);
  });

  it("mints a different token each time", async () => {
    const playerId = await insertPlayer("pat@example.com");

    const first = linkOf(await createSignInLink({ playerId, origin: ORIGIN }));
    const second = linkOf(await createSignInLink({ playerId, origin: ORIGIN }));

    expect(first.searchParams.get("token")).not.toBe(
      second.searchParams.get("token"),
    );
  });

  it("refuses a Player who no longer exists", async () => {
    const result = await createSignInLink({
      playerId: crypto.randomUUID(),
      origin: ORIGIN,
    });

    expect(result).toEqual({
      ok: false,
      error: "That player no longer exists.",
    });
  });

  it.each([null, "   "])(
    "refuses a Player whose email is %j",
    async (email) => {
      const playerId = await insertPlayer(email);

      const result = await createSignInLink({ playerId, origin: ORIGIN });

      expect(result).toEqual({
        ok: false,
        error: "That player needs an email address first.",
      });
    },
  );

  it("refuses without AUTH_SECRET, storing no token", async () => {
    vi.stubEnv("AUTH_SECRET", "");
    const playerId = await insertPlayer("pat@example.com");

    const result = await createSignInLink({ playerId, origin: ORIGIN });

    expect(result).toEqual({ ok: false, error: "AUTH_SECRET is not set." });
    expect(await db.select().from(verificationTokens)).toEqual([]);
  });
});
