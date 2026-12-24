import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { authSessions, players } from "@/db/schema";
import { auth } from "@/lib/auth/better-auth";
import { createSignInLink } from "@/lib/auth/sign-in-link";
import {
  TEST_ORIGIN,
  createBrowser,
  locationOf,
  type Browser,
} from "@/test/browser";
import { proxy } from "./proxy";

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

async function signedInBrowser() {
  vi.stubEnv("AUTH_SECRET", "test-secret");
  const [player] = await db
    .insert(players)
    .values({
      email: "pat@example.com",
      name: "Pat Player",
      firstName: "Pat",
      lastName: "Player",
    })
    .returning({ id: players.id });
  const link = await createSignInLink({
    playerId: player.id,
    origin: TEST_ORIGIN,
  });
  if (!link.ok) throw new Error(link.error);
  const browser = createBrowser(auth.handler);
  await browser.request(link.url);
  return browser;
}

async function open(browser: Browser, path: string) {
  const response = await proxy(
    new NextRequest(new URL(path, TEST_ORIGIN), { headers: browser.headers() }),
  );
  if (!response) throw new Error(`The proxy let ${path} through untouched`);
  return browser.keep(response);
}

function maxAgeDaysOf(response: Response, cookie: string) {
  const setCookie = response.headers
    .getSetCookie()
    .find((c) => c.startsWith(`${cookie}=`));
  const seconds = Number(/Max-Age=(\d+)/i.exec(setCookie ?? "")?.[1]);
  return (seconds * 1000) / DAY_MS;
}

describe("A signed-in Player", () => {
  it("passes on the cookie cache, without renewing a session less than a day old", async () => {
    const browser = await signedInBrowser();

    const response = await open(browser, "/matches/5");

    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it("renews the session for 400 days, once it's a day old", async () => {
    const browser = await signedInBrowser();
    vi.useFakeTimers({
      toFake: ["Date"],
      now: Date.now() + DAY_MS + MINUTE_MS,
    });
    try {
      const response = await open(browser, "/matches/5");

      expect(response.headers.get("x-middleware-next")).toBe("1");
      expect(maxAgeDaysOf(response, "better-auth.session_token")).toBe(400);
      const [session] = await db.select().from(authSessions);
      expect(session.expiresAt.getTime()).toBeGreaterThan(
        Date.now() + 399 * DAY_MS,
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("is signed out within 5 minutes of their session's deletion from Postgres", async () => {
    const browser = await signedInBrowser();
    await db.delete(authSessions);

    expect(locationOf(await open(browser, "/matches/5"))).toBeNull();

    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 5 * MINUTE_MS + 1 });
    try {
      expect(locationOf(await open(browser, "/matches/5"))).toBe(
        `${TEST_ORIGIN}/login?callbackUrl=%2Fmatches%2F5`,
      );
      expect(await open(browser, "/matches/5").then(locationOf)).toBe(
        `${TEST_ORIGIN}/login?callbackUrl=%2Fmatches%2F5`,
      );
      expect([...browser.cookies.keys()]).toEqual(["last-sign-in-method"]);
    } finally {
      vi.useRealTimers();
    }
  });
});
