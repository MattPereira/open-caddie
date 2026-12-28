import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { authSessions, authVerifications, players } from "@/db/schema";
import { createFirstPlatformAdmin } from "@/modules/players/server";
import { TEST_ORIGIN, createBrowser, locationOf } from "@/test/browser";
import { insertPlayer } from "@/test/players";
import { auth } from "./better-auth";
import { readSession } from "./session";
import { createSignInLink, createSignInLinkForEmail } from "./sign-in-link";
import { linkOf, signedInAs, signedInPlayerId } from "@/test/fixtures/sign-in";

const DAY_MS = 24 * 60 * 60 * 1000;

describe("createSignInLinkForEmail", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_SECRET", "test-secret");
  });

  it("links a Player's email to Better Auth's email sign-in", async () => {
    await createFirstPlatformAdmin({
      email: "admin@example.com",
      firstName: "Pat",
      lastName: "Admin",
    });

    const url = linkOf(
      await createSignInLinkForEmail({
        email: " Admin@Example.com ",
        origin: TEST_ORIGIN,
      }),
    );

    expect(url.origin).toBe(TEST_ORIGIN);
    expect(url.pathname).toBe("/api/auth/magic-link/verify");
    expect(url.searchParams.get("callbackURL")).toBe("/");
    expect(url.searchParams.get("token")).toMatch(/^[a-zA-Z]{32}$/);
  });

  it("refuses an email no Player has", async () => {
    const result = await createSignInLinkForEmail({
      email: " Nobody@Example.com ",
      origin: TEST_ORIGIN,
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

  it("stores only the token's hash, for the Player's email, valid for a day", async () => {
    const playerId = await insertPlayer(" Pat@Example.com ");
    const before = Date.now();

    const url = linkOf(
      await createSignInLink({ playerId, origin: TEST_ORIGIN }),
    );

    const token = url.searchParams.get("token") ?? "";
    const [stored] = await db.select().from(authVerifications);
    expect(stored.identifier).toBe(
      `magic-link:${createHash("sha256").update(token).digest("base64url")}`,
    );
    expect(JSON.parse(stored.value)).toEqual({
      type: "magic-link",
      email: "pat@example.com",
    });
    expect(stored.expiresAt.getTime()).toBeGreaterThanOrEqual(before + DAY_MS);
    expect(stored.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + DAY_MS);
  });

  it("mints a different token each time", async () => {
    const playerId = await insertPlayer("pat@example.com");

    const first = linkOf(
      await createSignInLink({ playerId, origin: TEST_ORIGIN }),
    );
    const second = linkOf(
      await createSignInLink({ playerId, origin: TEST_ORIGIN }),
    );

    expect(first.searchParams.get("token")).not.toBe(
      second.searchParams.get("token"),
    );
  });

  it("refuses a Player who no longer exists", async () => {
    const result = await createSignInLink({
      playerId: crypto.randomUUID(),
      origin: TEST_ORIGIN,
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

      const result = await createSignInLink({ playerId, origin: TEST_ORIGIN });

      expect(result).toEqual({
        ok: false,
        error: "That player needs an email address first.",
      });
    },
  );

  it("refuses without AUTH_SECRET, storing nothing", async () => {
    vi.stubEnv("AUTH_SECRET", "");
    const playerId = await insertPlayer("pat@example.com");

    const result = await createSignInLink({ playerId, origin: TEST_ORIGIN });

    expect(result).toEqual({ ok: false, error: "AUTH_SECRET is not set." });
    expect(await db.select().from(authVerifications)).toEqual([]);
  });
});

describe("A minted sign-in link", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_SECRET", "test-secret");
  });

  async function mint(playerId: string) {
    return linkOf(await createSignInLink({ playerId, origin: TEST_ORIGIN }));
  }

  it("signs the Player in and lands on home, in a session of its own", async () => {
    const playerId = await insertPlayer("pat@example.com", {
      isEmailVerified: true,
    });
    const browser = createBrowser(auth.handler);

    const response = await browser.request(await mint(playerId));

    expect(response.status).toBe(302);
    expect(locationOf(response)).toBe(`${TEST_ORIGIN}/`);
    expect(await signedInPlayerId(browser)).toBe(playerId);
    expect(
      await db
        .select({ userId: authSessions.userId })
        .from(authSessions)
        .where(eq(authSessions.userId, playerId)),
    ).toEqual([{ userId: playerId }]);
  });

  it("works once", async () => {
    const playerId = await insertPlayer("pat@example.com");
    const link = await mint(playerId);
    await createBrowser(auth.handler).request(link);

    const browser = createBrowser(auth.handler);
    const response = await browser.request(link);

    expect(locationOf(response)).toBe(
      `${TEST_ORIGIN}/login?error=INVALID_TOKEN`,
    );
    expect(await signedInPlayerId(browser)).toBeNull();
  });

  it("expires after a day", async () => {
    const playerId = await insertPlayer("pat@example.com");
    const link = await mint(playerId);
    await db
      .update(authVerifications)
      .set({ expiresAt: new Date(Date.now() - 1000) });

    const browser = createBrowser(auth.handler);
    const response = await browser.request(link);

    expect(locationOf(response)).toBe(
      `${TEST_ORIGIN}/login?error=INVALID_TOKEN`,
    );
    expect(await signedInPlayerId(browser)).toBeNull();
  });

  it("signs in a Player whose email was never verified, and marks it verified", async () => {
    const playerId = await insertPlayer("pat@example.com");
    const browser = createBrowser(auth.handler);

    await browser.request(await mint(playerId));

    expect(await signedInPlayerId(browser)).toBe(playerId);
    const [player] = await db
      .select({ isEmailVerified: players.isEmailVerified })
      .from(players)
      .where(eq(players.id, playerId));
    expect(player.isEmailVerified).toBe(true);
  });

  it("clears the signed-out guard as it signs in", async () => {
    const playerId = await insertPlayer("pat@example.com");
    const browser = createBrowser(auth.handler);
    browser.cookies.set("signed-out", "1");

    await browser.request(await mint(playerId));

    expect(browser.cookies.has("signed-out")).toBe(false);
    expect(await signedInPlayerId(browser)).toBe(playerId);
  });

  it("creates no Player for an email that lost its Player since", async () => {
    const playerId = await insertPlayer("pat@example.com");
    const link = await mint(playerId);
    await db.delete(players).where(eq(players.id, playerId));

    const response = await createBrowser(auth.handler).request(link);

    expect(locationOf(response)).toBe(
      `${TEST_ORIGIN}/login?error=new_user_signup_disabled`,
    );
    expect(await db.select().from(players)).toEqual([]);
  });
});

describe("A Better Auth session", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_SECRET", "test-secret");
  });

  async function signedIn() {
    const [player] = await db
      .insert(players)
      .values({
        email: "pat@example.com",
        name: "Pat Player",
        image: "https://example.com/pat.jpg",
        username: "pat",
        firstName: "Pat",
        lastName: "Player",
        role: "admin",
      })
      .returning({ id: players.id });
    return { browser: await signedInAs(player.id), playerId: player.id };
  }

  it("carries the Player's profile fields", async () => {
    const { browser, playerId } = await signedIn();

    const session = await readSession(browser.headers());

    expect(session?.user).toMatchObject({
      id: playerId,
      username: "pat",
      firstName: "Pat",
      lastName: "Player",
      role: "admin",
    });
  });

  it("won't let a Player set their photo or name past the players module", async () => {
    const { browser, playerId } = await signedIn();
    const storedPlayer = () =>
      db.select().from(players).where(eq(players.id, playerId));
    const before = await storedPlayer();

    const response = await browser.postJson("/api/auth/update-user", {
      image: "https://example.com/someone-else.jpg",
      name: "Someone Else",
    });

    expect(await storedPlayer()).toEqual(before);
    expect(response.status).toBe(404);
    expect(await response.text()).toBe("Not Found");
  });

  it("won't let a Player change their own role or profile fields", async () => {
    const { browser, playerId } = await signedIn();

    const response = await browser.postJson("/api/auth/update-user", {
      role: "user",
      username: "hacked",
    });

    expect(response.status).toBe(404);
    expect(await response.text()).toBe("Not Found");
    const [player] = await db
      .select({
        username: players.username,
        role: players.role,
      })
      .from(players)
      .where(eq(players.id, playerId));
    expect(player).toEqual({
      username: "pat",
      role: "admin",
    });
  });

  it("won't let a Player give themselves the admin role", async () => {
    const playerId = await insertPlayer("pat@example.com");
    const browser = await signedInAs(playerId);

    const response = await browser.request("/api/auth/update-user", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ role: "admin", name: "Pat" }),
    });

    expect(response.status).toBe(404);
    expect(await response.text()).toBe("Not Found");
    const [player] = await db
      .select({ role: players.role })
      .from(players)
      .where(eq(players.id, playerId));
    expect(player).toEqual({ role: "user" });
  });
});

describe("An emailed sign-in link", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_SECRET", "test-secret");
    vi.stubEnv("AUTH_RESEND_KEY", "re_test_key");
  });

  it("goes out through Resend, returns to the requested page and lasts a day", async () => {
    const playerId = await insertPlayer("pat@example.com");
    const sent: { to: string; text: string }[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      sent.push(JSON.parse(String(init.body)));
      return new Response("{}");
    });

    await auth.api.signInMagicLink({
      body: {
        email: "pat@example.com",
        callbackURL: "/matches/5",
        errorCallbackURL: "/login",
      },
      headers: createBrowser(auth.handler).headers(),
    });

    expect(sent.map(({ to }) => to)).toEqual(["pat@example.com"]);
    const [stored] = await db.select().from(authVerifications);
    expect(stored.expiresAt.getTime()).toBeGreaterThan(
      Date.now() + DAY_MS - 60_000,
    );
    const link = /https?:\/\/\S+/.exec(sent[0].text)?.[0] ?? "";
    const browser = createBrowser(auth.handler);
    const response = await browser.request(link);
    expect(locationOf(response)).toBe(`${TEST_ORIGIN}/matches/5`);
    expect(await signedInPlayerId(browser)).toBe(playerId);
  });

  it("sends nothing to an email no Player has, even asked for at the endpoint", async () => {
    await insertPlayer("pat@example.com");
    const sent: unknown[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      sent.push(JSON.parse(String(init.body)));
      return new Response("{}");
    });

    const response = await createBrowser(auth.handler).postJson(
      "/api/auth/sign-in/magic-link",
      { email: "stranger@example.com", callbackURL: "/" },
    );

    expect(response.status).toBe(200);
    expect(sent).toEqual([]);
  });
});

describe("Signing out", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_SECRET", "test-secret");
  });

  it("ends the session in Postgres, clears its cookies and sets the signed-out guard", async () => {
    const playerId = await insertPlayer("pat@example.com");
    const browser = await signedInAs(playerId);
    const sessionCookies = new Map(browser.cookies);

    await browser.request("/api/auth/sign-out", { method: "POST" });

    expect(await db.select().from(authSessions)).toEqual([]);
    expect([...browser.cookies]).toEqual([
      ["last-sign-in-method", "magic-link"],
      ["signed-out", "1"],
    ]);

    const restored = createBrowser(auth.handler);
    for (const [name, value] of sessionCookies)
      restored.cookies.set(name, value);
    restored.cookies.set("signed-out", "1");
    expect(await readSession(restored.headers())).toBeNull();
  });
});
