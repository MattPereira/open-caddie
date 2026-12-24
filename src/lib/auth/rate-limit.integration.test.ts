import { APIError } from "better-auth/api";
import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { authRateLimits, authSessions } from "@/db/schema";
import {
  TEST_ORIGIN,
  createBrowser,
  locationOf,
  type Browser,
} from "@/test/browser";
import {
  googleIdToken,
  linkOf,
  signedInPlayerId,
  stubGoogleKeys,
  tapGoogle,
} from "@/test/fixtures/sign-in";
import { insertPlayer } from "@/test/players";
import { auth } from "./better-auth";
import { handleAuthRequest } from "./handler";
import { clearRateLimits } from "./rate-limit";
import { signInBrowserWithCode } from "./sign-in-code";
import { createSignInLink } from "./sign-in-link";
import { requestSignInEmail } from "./sign-in-request";

const EMAIL = "pat@example.com";
const LIMITED = {
  ok: false,
  error: "Too many tries. Wait a few minutes and try again.",
};
const MINUTE_MS = 60 * 1000;

let codes: string[];

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", "test-secret");
  vi.stubEnv("AUTH_RESEND_KEY", "re_test_key");
  codes = [];
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const { text } = JSON.parse(String(init.body)) as { text: string };
    codes.push(/code on the sign-in page: (\d+)/.exec(text)?.[1] ?? "");
    return new Response("{}");
  });
});

function askFromForm(browser: Browser, email = EMAIL) {
  return requestSignInEmail({
    email,
    returnTo: "/matches/5",
    onFailure: "/login",
    headers: browser.headers(),
  });
}

function askAtEndpoint(browser: Browser) {
  return browser.postJson("/api/auth/sign-in/magic-link", { email: EMAIL });
}

function tryCodeOnScreen(browser: Browser, code: string) {
  return signInBrowserWithCode({
    email: EMAIL,
    code,
    headers: browser.headers(),
  });
}

function tryCodeAtEndpoint(browser: Browser, otp: string) {
  return browser.postJson("/api/auth/sign-in/email-otp", { email: EMAIL, otp });
}

function wrongCodeFor(code: string) {
  return code === "000000" ? "111111" : "000000";
}

async function times<T>(count: number, act: () => Promise<T>) {
  const results: T[] = [];
  for (let n = 0; n < count; n++) results.push(await act());
  return results;
}

async function letPass(minutes: number) {
  await db.update(authRateLimits).set({
    lastRequest: sql`${authRateLimits.lastRequest} - ${minutes * MINUTE_MS}`,
  });
}

describe("Asking for sign-in emails", () => {
  it("sends five from the login form, then refuses the sixth", async () => {
    await insertPlayer(EMAIL);
    const browser = createBrowser(auth.handler);

    expect(await times(5, () => askFromForm(browser))).toEqual(
      Array(5).fill({ ok: true }),
    );
    expect(await askFromForm(browser)).toEqual(LIMITED);

    expect(codes).toHaveLength(5);
  });

  it("sends five from the endpoint, then refuses the sixth", async () => {
    await insertPlayer(EMAIL);
    const browser = createBrowser(handleAuthRequest);

    const sent = await times(5, () => askAtEndpoint(browser));
    const refused = await askAtEndpoint(browser);

    expect(sent.map(({ status }) => status)).toEqual(Array(5).fill(200));
    expect(refused.status).toBe(429);
    expect(await refused.json()).toEqual({
      code: "TOO_MANY_TRIES",
      message: "Too many tries. Wait a few minutes and try again.",
    });
    expect(Number(refused.headers.get("X-Retry-After"))).toBeGreaterThan(
      14 * 60,
    );
    expect(codes).toHaveLength(5);
  });

  it("counts the form and the endpoint together", async () => {
    await insertPlayer(EMAIL);
    const browser = createBrowser(auth.handler);

    await times(3, () => askFromForm(browser));
    await times(2, () => askAtEndpoint(browser));

    expect(await askFromForm(browser)).toEqual(LIMITED);
    expect((await askAtEndpoint(browser)).status).toBe(429);
    expect(codes).toHaveLength(5);
  });

  it("sends only five when one address asks for ten Players at once", async () => {
    const emails = Array.from({ length: 10 }, (_, n) => `p${n}@example.com`);
    for (const email of emails) await insertPlayer(email);
    const browser = createBrowser(auth.handler);

    const results = await Promise.all(
      emails.map((email) => askFromForm(browser, email)),
    );

    expect(results.filter(({ ok }) => ok)).toHaveLength(5);
    expect(codes).toHaveLength(5);
  });

  it("still sends to another address's browser", async () => {
    await insertPlayer(EMAIL);
    await times(6, () => askFromForm(createBrowser(auth.handler, "192.0.2.1")));

    expect(await askFromForm(createBrowser(auth.handler, "192.0.2.2"))).toEqual(
      { ok: true },
    );
  });

  it("refuses until 15 minutes after the last email, then sends again", async () => {
    await insertPlayer(EMAIL);
    const browser = createBrowser(auth.handler);
    await times(5, () => askFromForm(browser));

    await letPass(14);
    expect(await askFromForm(browser)).toEqual(LIMITED);
    await letPass(1);

    expect(await times(5, () => askFromForm(browser))).toEqual(
      Array(5).fill({ ok: true }),
    );
    expect(await askFromForm(browser)).toEqual(LIMITED);
  });

  it("throws a 429 to any other server call", async () => {
    const headers = createBrowser(auth.handler).headers();
    const ask = () =>
      auth.api.signInMagicLink({ body: { email: EMAIL }, headers });
    await times(5, ask);

    await expect(ask()).rejects.toMatchObject({
      statusCode: 429,
      body: {
        code: "TOO_MANY_TRIES",
        message: "Too many tries. Wait a few minutes and try again.",
      },
    });
  });

  it.each([
    new Error("Resend is down"),
    Object.assign(new Error("Not Better Auth's"), {
      body: { code: "TOO_MANY_TRIES" },
    }),
    new APIError("INTERNAL_SERVER_ERROR"),
    new APIError("BAD_REQUEST", { message: "Postgres is down", code: "OTHER" }),
  ])("throws %s rather than blaming the limit", async (failure) => {
    vi.spyOn(auth.api, "signInMagicLink").mockRejectedValueOnce(failure);

    await expect(askFromForm(createBrowser(auth.handler))).rejects.toBe(
      failure,
    );
  });
});

describe("Trying sign-in codes", () => {
  it("refuses the right code after ten tries on the code screen, until 10 minutes pass", async () => {
    await insertPlayer(EMAIL);
    const browser = createBrowser(auth.handler);
    await times(10, () => tryCodeOnScreen(browser, "000000"));
    await askFromForm(browser);

    expect(await tryCodeOnScreen(browser, codes[0])).toEqual(LIMITED);
    expect(await db.select().from(authSessions)).toEqual([]);

    await letPass(10);
    expect(await tryCodeOnScreen(browser, codes[0])).toEqual({ ok: true });
  });

  it("refuses the right code after ten tries at the endpoint", async () => {
    await insertPlayer(EMAIL);
    const browser = createBrowser(auth.handler);
    await askFromForm(browser);
    const wrong = wrongCodeFor(codes[0]);
    const tries = await times(10, () => tryCodeAtEndpoint(browser, wrong));
    await askFromForm(browser);

    const refused = await tryCodeAtEndpoint(browser, codes[1]);

    expect(tries.map(({ status }) => status)).not.toContain(429);
    expect(refused.status).toBe(429);
    expect(await signedInPlayerId(browser)).toBeNull();
  });
});

describe("Opening sign-in links", () => {
  async function linkFor(playerId: string, returnTo: string) {
    const link = linkOf(
      await createSignInLink({ playerId, origin: TEST_ORIGIN }),
    );
    link.searchParams.set("callbackURL", returnTo);
    return link;
  }

  function openBadLink(browser: Browser) {
    return browser.request("/api/auth/magic-link/verify?token=wrong");
  }

  it("sends the eleventh to the login page with the message, leaving the link good for later", async () => {
    const playerId = await insertPlayer(EMAIL);
    const link = await linkFor(playerId, "/matches/5");
    const browser = createBrowser(handleAuthRequest);
    const tries = await times(10, () => openBadLink(browser));

    const refused = await browser.request(link);

    expect(tries.map(locationOf)).toEqual(
      Array(10).fill(expect.stringContaining("error=INVALID_TOKEN")),
    );
    expect(refused.status).toBe(302);
    expect(locationOf(refused)).toBe(
      "/login?callbackUrl=%2Fmatches%2F5&error=TOO_MANY_TRIES",
    );
    expect(await signedInPlayerId(browser)).toBeNull();

    await letPass(10);
    await browser.request(link);
    expect(await signedInPlayerId(browser)).toBe(playerId);
  });

  it("sends a limited link that names no page to the login page alone", async () => {
    const browser = createBrowser(handleAuthRequest);
    await times(10, () => openBadLink(browser));

    expect(locationOf(await openBadLink(browser))).toBe(
      "/login?error=TOO_MANY_TRIES",
    );
  });

  it.each(["https://evil.test/", "//evil.test"])(
    "never sends a limited browser on to %s",
    async (elsewhere) => {
      const playerId = await insertPlayer(EMAIL);
      const browser = createBrowser(handleAuthRequest);
      await times(10, () => openBadLink(browser));

      const refused = await browser.request(await linkFor(playerId, elsewhere));

      expect(locationOf(refused)).toBe("/login?error=TOO_MANY_TRIES");
    },
  );
});

describe("Tapping Google One Tap", () => {
  const PAT = { sub: "google-pat", email: EMAIL };

  beforeEach(stubGoogleKeys);

  it("refuses the eleventh try, until 10 minutes pass", async () => {
    const playerId = await insertPlayer(EMAIL);
    const browser = createBrowser(handleAuthRequest);
    const tries = await times(10, () => tapGoogle(browser, "not-a-token"));

    const refused = await tapGoogle(browser, googleIdToken(PAT));

    expect(tries.map(({ status }) => status)).toEqual(Array(10).fill(400));
    expect(refused.status).toBe(429);
    expect(await refused.json()).toEqual({
      code: "TOO_MANY_TRIES",
      message: "Too many tries. Wait a few minutes and try again.",
    });
    expect(await db.select().from(authSessions)).toEqual([]);

    await letPass(9);
    expect((await tapGoogle(browser, googleIdToken(PAT))).status).toBe(429);
    await letPass(1);
    await tapGoogle(browser, googleIdToken(PAT));
    expect(await signedInPlayerId(browser)).toBe(playerId);
  });

  it("counts server calls in the same allowance", async () => {
    const browser = createBrowser(handleAuthRequest);
    await times(10, () => tapGoogle(browser, "not-a-token"));

    await expect(
      auth.api.oneTapCallback({
        body: { idToken: googleIdToken(PAT) },
        headers: browser.headers(),
      }),
    ).rejects.toMatchObject({
      statusCode: 429,
      body: { code: "TOO_MANY_TRIES" },
    });
  });
});

describe("The limits", () => {
  it("leave reading the session uncounted, so it needs no Postgres when signed out", async () => {
    const browser = createBrowser(auth.handler);

    expect((await browser.request("/api/auth/get-session")).status).toBe(200);

    expect(await db.select().from(authRateLimits)).toEqual([]);
  });

  it("start over once cleared", async () => {
    await insertPlayer(EMAIL);
    const browser = createBrowser(auth.handler);
    await times(5, () => askFromForm(browser));

    await clearRateLimits();

    expect(await askFromForm(browser)).toEqual({ ok: true });
  });
});
