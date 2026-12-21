import { readdirSync } from "node:fs";
import { encode } from "next-auth/jwt";
import { NextRequest, type NextFetchEvent } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

process.env.DATABASE_URL = "postgres://unused@127.0.0.1:1/unreachable";
process.env.AUTH_SECRET = "proxy-test-secret";
delete process.env.AUTH_URL;

const current = vi.hoisted(() => ({
  request: undefined as NextRequest | undefined,
}));
vi.mock("next/headers", () => ({
  headers: async () => current.request?.headers,
  cookies: async () => current.request?.cookies,
}));

const { proxy } = await import("./proxy");

const ORIGIN = "https://opencaddie.test";
const SESSION_COOKIE = "__Secure-authjs.session-token";
const DAY = 24 * 60 * 60;

type RequestOptions = { method?: string; headers?: Record<string, string> };

async function open(path: string, init?: RequestOptions) {
  const request = new NextRequest(`${ORIGIN}${path}`, init);
  current.request = request;
  return proxy(request, {} as NextFetchEvent);
}

async function redirectFor(path: string, init?: RequestOptions) {
  const response = await open(path, init);
  return response?.headers.get("location") ?? null;
}

async function sessionCookie(maxAge = 30 * DAY) {
  const token = await encode({
    token: { id: "player-1" },
    secret: "proxy-test-secret",
    salt: SESSION_COOKIE,
    maxAge,
  });
  return `${SESSION_COOKIE}=${token}`;
}

function cookiesSetBy(response: Awaited<ReturnType<typeof open>>) {
  return response?.headers.getSetCookie() ?? [];
}

describe("signed out", () => {
  it("sets no cookie", async () => {
    expect(cookiesSetBy(await open("/matches/5"))).toEqual([]);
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
    "/api/auth/callback/resend",
    "/api/cron/course-scorecard-import-cleanup",
    "/api/stats",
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

describe("signed in", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2027-01-01T00:00:00Z") });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(["/", "/matches/5", "/no-such-page"])(
    "lets %s through",
    async (path) => {
      const response = await open(path, {
        headers: { cookie: await sessionCookie() },
      });

      expect(response?.headers.get("x-middleware-next")).toBe("1");
    },
  );

  it("renews the session for 400 days, with Postgres unreachable", async () => {
    const response = await open("/matches/5", {
      headers: { cookie: await sessionCookie() },
    });

    const renewed =
      cookiesSetBy(response).find((cookie) =>
        cookie.startsWith(`${SESSION_COOKIE}=`),
      ) ?? "";
    expect(renewed).toContain("Expires=Sat, 05 Feb 2028 00:00:00 GMT");

    vi.setSystemTime(new Date("2028-02-04T00:00:00Z"));
    expect(
      await redirectFor("/", { headers: { cookie: renewed.split(";")[0] } }),
    ).toBeNull();
  });

  it("sends a Player whose session has expired to /login", async () => {
    const cookie = await sessionCookie(DAY);
    vi.setSystemTime(new Date("2027-01-03T00:00:00Z"));

    expect(await redirectFor("/", { headers: { cookie } })).toBe(
      `${ORIGIN}/login`,
    );
  });

  it.each<[string, string, RequestOptions]>([
    ["an open path", "/api/auth/signout", {}],
    [
      "a Server Action call, which may be the sign-out",
      "/",
      { method: "POST", headers: { "next-action": "7f1a49" } },
    ],
  ])("leaves the session alone on %s", async (_request, path, init) => {
    const response = await open(path, {
      ...init,
      headers: { ...init.headers, cookie: await sessionCookie() },
    });

    expect(cookiesSetBy(response)).toEqual([]);
  });
});

describe("after signing out", () => {
  it("refuses a session that a late renewal restored", async () => {
    const response = await open("/matches/5", {
      headers: { cookie: `${await sessionCookie()}; signed-out=1` },
    });

    expect(response?.headers.get("location")).toBe(
      `${ORIGIN}/login?callbackUrl=%2Fmatches%2F5`,
    );
    expect(cookiesSetBy(response)).toEqual([]);
  });
});
