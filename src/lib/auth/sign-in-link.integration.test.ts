import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import {
  authAccounts,
  authSessions,
  authVerifications,
  players,
} from "@/db/schema";
import { createFirstPlatformAdmin } from "@/modules/players/server";
import {
  TEST_ORIGIN,
  createBrowser,
  locationOf,
  type Browser,
} from "@/test/browser";
import { auth } from "./better-auth";
import { readSession } from "./session";
import { createSignInLink, createSignInLinkForEmail } from "./sign-in-link";

const DAY_MS = 24 * 60 * 60 * 1000;

async function insertPlayer(
  email: string | null,
  { isEmailVerified = false } = {},
) {
  const [player] = await db
    .insert(players)
    .values({ email, firstName: "Pat", lastName: "Player", isEmailVerified })
    .returning({ id: players.id });
  return player.id;
}

function linkOf(result: Awaited<ReturnType<typeof createSignInLink>>) {
  if (!result.ok) throw new Error(result.error);
  return new URL(result.url);
}

async function signedInAs(playerId: string) {
  const browser = createBrowser(auth.handler);
  await browser.request(
    linkOf(await createSignInLink({ playerId, origin: TEST_ORIGIN })),
  );
  return browser;
}

async function signedInPlayerId(browser: Browser) {
  const session = await auth.api.getSession({ headers: browser.headers() });
  return session?.user.id ?? null;
}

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
        username: "pat",
        firstName: "Pat",
        lastName: "Player",
        isPlatformAdmin: true,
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
      isPlatformAdmin: true,
    });
  });

  it("won't let a Player change their own Platform Admin or profile fields", async () => {
    const { browser, playerId } = await signedIn();

    await browser.request("/api/auth/update-user", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ isPlatformAdmin: false, username: "hacked" }),
    });

    const [player] = await db
      .select({
        username: players.username,
        isPlatformAdmin: players.isPlatformAdmin,
      })
      .from(players)
      .where(eq(players.id, playerId));
    expect(player).toEqual({ username: "pat", isPlatformAdmin: true });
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

    const response = await createBrowser(auth.handler).request(
      "/api/auth/sign-in/magic-link",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: "stranger@example.com",
          callbackURL: "/",
        }),
      },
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
    expect([...browser.cookies]).toEqual([["signed-out", "1"]]);

    const restored = createBrowser(auth.handler);
    for (const [name, value] of sessionCookies)
      restored.cookies.set(name, value);
    restored.cookies.set("signed-out", "1");
    expect(await readSession(restored.headers())).toBeNull();
  });
});

const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";

function unsignedIdToken(claims: Record<string, unknown>) {
  const part = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${part({ alg: "RS256", typ: "JWT" })}.${part({
    iss: "https://accounts.google.com",
    aud: process.env.AUTH_GOOGLE_ID,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 3600,
    ...claims,
  })}.c2lnbmF0dXJl`;
}

async function signInWithGoogle(
  browser: Browser,
  google: { sub: string; email: string },
  errorCallbackURL = "/login",
) {
  const started = await browser.request("/api/auth/sign-in/social", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      provider: "google",
      callbackURL: "/matches/5",
      errorCallbackURL,
    }),
  });
  const { url } = (await started.json()) as { url: string };
  const state = new URL(url).searchParams.get("state") ?? "";

  const realFetch = globalThis.fetch;
  vi.stubGlobal(
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const target = input instanceof Request ? input.url : String(input);
      if (target !== GOOGLE_TOKEN_ENDPOINT) return realFetch(input, init);
      return Response.json({
        access_token: "google-access-token",
        token_type: "Bearer",
        expires_in: 3600,
        scope: "openid email profile",
        id_token: unsignedIdToken({
          ...google,
          email_verified: true,
          name: "Pat Google",
        }),
      });
    },
  );

  return browser.request(
    `/api/auth/callback/google?${new URLSearchParams({ code: "google-code", state })}`,
  );
}

describe("Signing in with Google", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_SECRET", "test-secret");
  });

  it("finds the Player by a Google link copied from Auth.js, whatever the email says", async () => {
    const playerId = await insertPlayer("pat@example.com");
    await db.insert(authAccounts).values({
      providerId: "google",
      accountId: "google-pat",
      userId: playerId,
    });
    const browser = createBrowser(auth.handler);

    const response = await signInWithGoogle(browser, {
      sub: "google-pat",
      email: "pat.since@example.com",
    });

    expect(locationOf(response)).toBe("/matches/5");
    expect(await signedInPlayerId(browser)).toBe(playerId);
    expect(await db.select().from(authAccounts)).toHaveLength(1);
  });

  it("links a Player whose email was never verified, matching the email in any case", async () => {
    const playerId = await insertPlayer("pat@example.com");
    const browser = createBrowser(auth.handler);

    const response = await signInWithGoogle(browser, {
      sub: "google-pat",
      email: "Pat@Example.com",
    });

    expect(locationOf(response)).toBe("/matches/5");
    expect(await signedInPlayerId(browser)).toBe(playerId);
    expect(
      await db
        .select({
          userId: authAccounts.userId,
          accountId: authAccounts.accountId,
        })
        .from(authAccounts),
    ).toEqual([{ userId: playerId, accountId: "google-pat" }]);
  });

  it("refuses someone who isn't a Player, naming the email and creating no Player", async () => {
    const browser = createBrowser(auth.handler);

    const response = await signInWithGoogle(browser, {
      sub: "google-stranger",
      email: "Stranger@Example.com",
    });

    expect(locationOf(response)).toBe(
      "/login?error=AccessDenied&email=stranger%40example.com",
    );
    expect(await signedInPlayerId(browser)).toBeNull();
    expect(await db.select().from(players)).toEqual([]);
    expect(await db.select().from(authAccounts)).toEqual([]);
  });

  it("refuses someone who isn't a Player, still remembering the page they asked for", async () => {
    const response = await signInWithGoogle(
      createBrowser(auth.handler),
      { sub: "google-stranger", email: "stranger@example.com" },
      "/login?callbackUrl=%2Fmatches%2F5",
    );

    expect(locationOf(response)).toBe(
      "/login?callbackUrl=%2Fmatches%2F5&error=AccessDenied&email=stranger%40example.com",
    );
  });

  it("signs in the Google account's Player, not whoever was signed in on the device", async () => {
    const earlierId = await insertPlayer("earlier@example.com");
    const googleId = await insertPlayer("google@example.com");
    const browser = await signedInAs(earlierId);

    await signInWithGoogle(browser, {
      sub: "google-other",
      email: "google@example.com",
    });

    expect(await signedInPlayerId(browser)).toBe(googleId);
    expect(
      await db.select({ userId: authAccounts.userId }).from(authAccounts),
    ).toEqual([{ userId: googleId }]);
  });

  it("returns a cancelled sign-in to the sign-in page with an error", async () => {
    const browser = createBrowser(auth.handler);
    const started = await browser.request("/api/auth/sign-in/social", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        provider: "google",
        callbackURL: "/",
        errorCallbackURL: "/login",
      }),
    });
    const { url } = (await started.json()) as { url: string };
    const state = new URL(url).searchParams.get("state") ?? "";

    const response = await browser.request(
      `/api/auth/callback/google?${new URLSearchParams({ error: "access_denied", state })}`,
    );

    expect(locationOf(response)).toBe("/login?error=access_denied");
    expect(await signedInPlayerId(browser)).toBeNull();
  });
});
