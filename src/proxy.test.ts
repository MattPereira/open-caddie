import { createHmac } from "node:crypto";
import { readdirSync } from "node:fs";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SECRET = "proxy-test-secret-proxy-test-secret";
process.env.DATABASE_URL = "postgres://unused@127.0.0.1:1/unreachable";
process.env.AUTH_SECRET = SECRET;
process.env.VERCEL_URL = "opencaddie.test";

const postgres = vi.hoisted(() => ({ reads: 0 }));
vi.mock("@/db", async (importOriginal) => {
  const { db } = await importOriginal<typeof import("@/db")>();
  return {
    db: new Proxy(db, {
      get(target, property, receiver) {
        postgres.reads += 1;
        return Reflect.get(target, property, receiver);
      },
    }),
  };
});

const { proxy } = await import("./proxy");

const ORIGIN = "https://opencaddie.test";
const SESSION_TOKEN = "better-auth.session_token";
const SESSION_DATA = "better-auth.session_data";
const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

type RequestOptions = { method?: string; headers?: Record<string, string> };

async function open(path: string, init?: RequestOptions) {
  return proxy(
    new NextRequest(`${ORIGIN}${path}`, {
      ...init,
      headers: { host: new URL(ORIGIN).host, ...init?.headers },
    }),
  );
}

async function redirectFor(path: string, init?: RequestOptions) {
  const response = await open(path, init);
  return response?.headers.get("location") ?? null;
}

function signedCookieValue(value: string, secret = SECRET) {
  const signature = createHmac("sha256", secret).update(value).digest("base64");
  return encodeURIComponent(`${value}.${signature}`);
}

function sessionCookies({
  secret = SECRET,
  sessionExpiresIn = 400 * DAY_MS,
  cacheExpiresIn = 5 * MINUTE_MS,
} = {}) {
  const now = Date.now();
  const token = "session-token-1";
  const sessionData = {
    session: {
      id: "session-1",
      token,
      // oxlint-disable-next-line local/player-domain-term -- Better Auth session shape
      userId: "player-1",
      expiresAt: new Date(now + sessionExpiresIn).toISOString(),
      createdAt: new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
    },
    // oxlint-disable-next-line local/player-domain-term -- Better Auth session shape
    user: {
      id: "player-1",
      email: "player@example.com",
      emailVerified: true,
      name: "Pat Player",
      createdAt: new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
    },
    updatedAt: now,
    version: "1",
  };
  const expiresAt = now + cacheExpiresIn;
  const signature = createHmac("sha256", secret)
    .update(JSON.stringify({ ...sessionData, expiresAt }))
    .digest("base64url");
  const cache = Buffer.from(
    JSON.stringify({ session: sessionData, expiresAt, signature }),
  ).toString("base64url");
  return `${SESSION_TOKEN}=${signedCookieValue(token, secret)}; ${SESSION_DATA}=${cache}`;
}

function cookiesSetBy(response: Awaited<ReturnType<typeof open>>) {
  return response?.headers.getSetCookie() ?? [];
}

beforeEach(() => {
  postgres.reads = 0;
});

describe("signed out", () => {
  it("sets no cookie and reads no Postgres", async () => {
    expect(cookiesSetBy(await open("/matches/5"))).toEqual([]);
    expect(postgres.reads).toBe(0);
  });

  it("sends the home page to a bare /login", async () => {
    expect(await redirectFor("/")).toBe(`${ORIGIN}/login`);
  });

  it.each([
    "/matches",
    "/matches/5",
    "/matches/5/opengraph-image-1abc2d",
    "/tournaments/7/opengraph-image-1abc2d",
    "/clubs/a.png",
    "/clubs/ccgc/availability",
    "/clubs/ccgc/availability/1",
    "/clubs/ccgc/availability/1/players/p1",
    "/availability",
    "/availability/continue/extra",
    "/players/robots.txt",
    "/login/extra",
    "/icons",
    "/api/upload",
    "/api/authors",
    "/api/stats/extra",
    "/no-such-page",
  ])("sends %s to /login, remembering it", async (path) => {
    expect(await redirectFor(path)).toBe(
      `${ORIGIN}/login?callbackUrl=${encodeURIComponent(path)}`,
    );
  });

  it("remembers the query string", async () => {
    expect(await redirectFor("/clubs/ccgc?season=2&tab=a")).toBe(
      `${ORIGIN}/login?callbackUrl=${encodeURIComponent("/clubs/ccgc?season=2&tab=a")}`,
    );
  });

  it.each([
    "/login",
    "/login?error=AccessDenied",
    "/api/auth/magic-link/verify",
    "/api/auth/callback/google",
    "/api/cron/course-scorecard-import-cleanup",
    "/api/stats",
    "/availability/continue?request=1&token=abc",
    "/opengraph-image",
    "/icon",
    "/icon.svg",
    "/apple-icon",
    "/pwa-icons/circle-192",
    "/manifest.webmanifest",
    "/robots.txt",
  ])("lets %s through", async (path) => {
    expect(await redirectFor(path)).toBeNull();
  });

  it("lets a Server Action call through, to refuse in its own words", async () => {
    expect(
      await redirectFor("/rounds/5/play", {
        method: "POST",
        headers: { "next-action": "7f1a49" },
      }),
    ).toBeNull();
  });

  it.each([
    ["a page request naming a Server Action", "GET", { "next-action": "7f" }],
    ["a form post naming none", "POST", undefined],
  ])("sends %s to /login", async (_request, method, headers) => {
    expect(await redirectFor("/matches/5", { method, headers })).toBe(
      `${ORIGIN}/login?callbackUrl=%2Fmatches%2F5`,
    );
  });

  it("lets every file in public/ through", async () => {
    const files = readdirSync("public", {
      recursive: true,
      withFileTypes: true,
    })
      .filter((entry) => entry.isFile())
      .map((entry) =>
        `${entry.parentPath}/${entry.name}`.replace(/^public/, ""),
      );
    expect(files).toContain("/google.svg");

    const redirected = [];
    for (const file of files) {
      if (await redirectFor(file)) redirected.push(file);
    }
    expect(redirected).toEqual([]);
  });
});

describe("with a forged session cookie", () => {
  it.each([
    [
      "signed with another secret",
      () => sessionCookies({ secret: "x".repeat(32) }),
    ],
    ["unsigned", () => `${SESSION_TOKEN}=session-token-1`],
    [
      "of junk",
      () => `${SESSION_TOKEN}=${"a".repeat(200)}; ${SESSION_DATA}=junk`,
    ],
  ])(
    "sends a cookie %s to /login, reading no Postgres",
    async (_forgery, cookie) => {
      expect(
        await redirectFor("/matches/5", { headers: { cookie: cookie() } }),
      ).toBe(`${ORIGIN}/login?callbackUrl=%2Fmatches%2F5`);
      expect(postgres.reads).toBe(0);
    },
  );
});

describe("signed in", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2027-01-01T00:00:00Z") });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(["/", "/matches/5", "/no-such-page"])(
    "lets %s through from the cookie cache, reading no Postgres",
    async (path) => {
      const response = await open(path, {
        headers: { cookie: sessionCookies() },
      });

      expect(response?.headers.get("x-middleware-next")).toBe("1");
      expect(postgres.reads).toBe(0);
    },
  );

  it("reads Postgres once the cookie cache has run out", async () => {
    const cookie = sessionCookies({ cacheExpiresIn: MINUTE_MS });
    vi.setSystemTime(new Date("2027-01-01T00:02:00Z"));

    await expect(open("/matches/5", { headers: { cookie } })).rejects.toThrow(
      "Failed to get session",
    );
    expect(postgres.reads).toBeGreaterThan(0);
  });

  it.each<[string, string, RequestOptions]>([
    ["an open path", "/api/auth/sign-out", {}],
    [
      "a Server Action call, which may be the sign-out",
      "/",
      { method: "POST", headers: { "next-action": "7f1a49" } },
    ],
  ])("leaves the session alone on %s", async (_request, path, init) => {
    const response = await open(path, {
      ...init,
      headers: { ...init.headers, cookie: sessionCookies() },
    });

    expect(cookiesSetBy(response)).toEqual([]);
  });
});

describe("after signing out", () => {
  it("refuses a session that a late response restored, reading no Postgres", async () => {
    const response = await open("/matches/5", {
      headers: { cookie: `${sessionCookies()}; signed-out=1` },
    });

    expect(response?.headers.get("location")).toBe(
      `${ORIGIN}/login?callbackUrl=%2Fmatches%2F5`,
    );
    expect(cookiesSetBy(response)).toEqual([]);
    expect(postgres.reads).toBe(0);
  });
});
