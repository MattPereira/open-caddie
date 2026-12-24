import { APIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { authSessions, authVerifications, players } from "@/db/schema";
import {
  TEST_ORIGIN,
  createBrowser,
  locationOf,
  type Browser,
} from "@/test/browser";
import { signedInPlayerId } from "@/test/fixtures/sign-in";
import { insertPlayer } from "@/test/players";
import { auth } from "./better-auth";
import { lastSignInMethod } from "./last-sign-in-method";
import { signInBrowserWithCode } from "./sign-in-code";

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

type SentEmail = { to: string; text: string; html: string };

let sent: SentEmail[];

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", "test-secret");
  vi.stubEnv("AUTH_RESEND_KEY", "re_test_key");
  sent = [];
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)));
    return new Response("{}");
  });
});

async function askForSignInEmail(email: string) {
  await auth.api.signInMagicLink({
    body: { email, callbackURL: "/matches/5", errorCallbackURL: "/login" },
    headers: createBrowser(auth.handler).headers(),
  });
}

function codeIn(email: SentEmail) {
  return /code on the sign-in page: (\d+)/.exec(email.text)?.[1] ?? "";
}

function linkIn(email: SentEmail) {
  return /https?:\/\/\S+/.exec(email.text)?.[0] ?? "";
}

function signInAtEndpoint(browser: Browser, email: string, otp: string) {
  return browser.postJson("/api/auth/sign-in/email-otp", { email, otp });
}

function wrongCodeFor(code: string) {
  return code === "000000" ? "111111" : "000000";
}

describe("A sign-in email", () => {
  it("carries a link and a 6-digit code in one email", async () => {
    await insertPlayer("pat@example.com");

    await askForSignInEmail("pat@example.com");

    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("pat@example.com");
    expect(codeIn(sent[0])).toMatch(/^\d{6}$/);
    expect(linkIn(sent[0])).toContain("/api/auth/magic-link/verify?token=");
  });

  it("stores the code hashed, for 10 minutes, beside the link's 24 hours", async () => {
    await insertPlayer("pat@example.com");
    const before = Date.now();

    await askForSignInEmail("pat@example.com");

    const code = codeIn(sent[0]);
    const [stored] = await db
      .select()
      .from(authVerifications)
      .where(eq(authVerifications.identifier, "sign-in-otp-pat@example.com"));
    expect(stored.value).not.toContain(code);
    expect(stored.expiresAt.getTime()).toBeGreaterThanOrEqual(
      before + 10 * MINUTE_MS,
    );
    expect(stored.expiresAt.getTime()).toBeLessThanOrEqual(
      Date.now() + 10 * MINUTE_MS,
    );
    const all = await db.select().from(authVerifications);
    const link = all.find((row) => row.identifier.startsWith("magic-link:"));
    expect(link?.expiresAt.getTime()).toBeGreaterThan(
      Date.now() + DAY_MS - MINUTE_MS,
    );
  });

  it("signs the Player in with its code, clearing the signed-out guard", async () => {
    const playerId = await insertPlayer("pat@example.com");
    await askForSignInEmail("pat@example.com");
    const browser = createBrowser(auth.handler);
    browser.cookies.set("signed-out", "1");

    const response = await signInAtEndpoint(
      browser,
      "Pat@Example.com",
      codeIn(sent[0]),
    );

    expect(response.status).toBe(200);
    expect(await signedInPlayerId(browser)).toBe(playerId);
    expect(browser.cookies.has("signed-out")).toBe(false);
    expect(
      await db
        .select({ userId: authSessions.userId })
        .from(authSessions)
        .where(eq(authSessions.userId, playerId)),
    ).toEqual([{ userId: playerId }]);
  });

  it("marks Email as the last way in after signing in with its code, and still does after signing out", async () => {
    await insertPlayer("pat@example.com");
    await askForSignInEmail("pat@example.com");
    const browser = createBrowser(auth.handler);

    await signInAtEndpoint(browser, "pat@example.com", codeIn(sent[0]));

    expect(lastSignInMethod(browser.headers())).toBe("email");
    await browser.request("/api/auth/sign-out", { method: "POST" });
    expect(lastSignInMethod(browser.headers())).toBe("email");
  });

  it("marks no last way in after a wrong code", async () => {
    await insertPlayer("pat@example.com");
    await askForSignInEmail("pat@example.com");
    const browser = createBrowser(auth.handler);

    await signInAtEndpoint(
      browser,
      "pat@example.com",
      wrongCodeFor(codeIn(sent[0])),
    );

    expect(lastSignInMethod(browser.headers())).toBeNull();
  });

  it("still signs the Player in with its link", async () => {
    const playerId = await insertPlayer("pat@example.com");
    await askForSignInEmail("pat@example.com");
    const browser = createBrowser(auth.handler);

    const response = await browser.request(linkIn(sent[0]));

    expect(locationOf(response)).toBe(`${TEST_ORIGIN}/matches/5`);
    expect(await signedInPlayerId(browser)).toBe(playerId);
  });

  it("carries the same when asked for at the endpoint", async () => {
    await insertPlayer("pat@example.com");

    const response = await createBrowser(auth.handler).postJson(
      "/api/auth/sign-in/magic-link",
      { email: "pat@example.com", callbackURL: "/" },
    );

    expect(response.status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(codeIn(sent[0])).toMatch(/^\d{6}$/);
    expect(linkIn(sent[0])).toContain("/api/auth/magic-link/verify?token=");
  });

  it("gives a new code with each email, retiring the last", async () => {
    await insertPlayer("pat@example.com");
    await askForSignInEmail("pat@example.com");
    await askForSignInEmail("pat@example.com");
    const [first, second] = sent.map(codeIn);
    const browser = createBrowser(auth.handler);

    expect(
      await signInBrowserWithCode({
        email: "pat@example.com",
        code: first,
        headers: browser.headers(),
      }),
    ).toEqual({
      ok: false,
      error:
        "That code isn't right, or it's used up. Check the email, or send a new email for a new code.",
    });
    expect(
      await signInBrowserWithCode({
        email: "pat@example.com",
        code: second,
        headers: browser.headers(),
      }),
    ).toEqual({ ok: true });
  });
});

describe("signInBrowserWithCode", () => {
  it("signs in with the emailed code, spaces and all", async () => {
    await insertPlayer("pat@example.com");
    await askForSignInEmail("pat@example.com");
    const code = codeIn(sent[0]);

    const result = await signInBrowserWithCode({
      email: "pat@example.com",
      code: ` ${code.slice(0, 3)} ${code.slice(3)} `,
      headers: createBrowser(auth.handler).headers(),
    });

    expect(result).toEqual({ ok: true });
    expect(await db.select().from(authSessions)).toHaveLength(1);
  });

  it("refuses a wrong code", async () => {
    await insertPlayer("pat@example.com");
    await askForSignInEmail("pat@example.com");

    const result = await signInBrowserWithCode({
      email: "pat@example.com",
      code: wrongCodeFor(codeIn(sent[0])),
      headers: createBrowser(auth.handler).headers(),
    });

    expect(result).toEqual({
      ok: false,
      error:
        "That code isn't right, or it's used up. Check the email, or send a new email for a new code.",
    });
    expect(await db.select().from(authSessions)).toEqual([]);
  });

  it("refuses an expired code", async () => {
    await insertPlayer("pat@example.com");
    await askForSignInEmail("pat@example.com");
    await db
      .update(authVerifications)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(authVerifications.identifier, "sign-in-otp-pat@example.com"));

    const result = await signInBrowserWithCode({
      email: "pat@example.com",
      code: codeIn(sent[0]),
      headers: createBrowser(auth.handler).headers(),
    });

    expect(result).toEqual({
      ok: false,
      error: "That code has expired. Send a new email for a new code.",
    });
    expect(await db.select().from(authSessions)).toEqual([]);
  });

  it("refuses even the right code after three wrong tries", async () => {
    await insertPlayer("pat@example.com");
    await askForSignInEmail("pat@example.com");
    const code = codeIn(sent[0]);
    const headers = createBrowser(auth.handler).headers();
    for (let tries = 0; tries < 3; tries++) {
      await signInBrowserWithCode({
        email: "pat@example.com",
        code: wrongCodeFor(code),
        headers,
      });
    }

    const result = await signInBrowserWithCode({
      email: "pat@example.com",
      code,
      headers,
    });

    expect(result).toEqual({
      ok: false,
      error:
        "Too many wrong tries for that code. Send a new email for a new code.",
    });
    expect(await db.select().from(authSessions)).toEqual([]);
  });

  it("refuses a code it has locked out as used up, on every later try", async () => {
    await insertPlayer("pat@example.com");
    await askForSignInEmail("pat@example.com");
    const code = codeIn(sent[0]);
    const headers = createBrowser(auth.handler).headers();
    for (let tries = 0; tries < 4; tries++) {
      await signInBrowserWithCode({
        email: "pat@example.com",
        code: wrongCodeFor(code),
        headers,
      });
    }

    const result = await signInBrowserWithCode({
      email: "pat@example.com",
      code,
      headers,
    });

    expect(result).toEqual({
      ok: false,
      error:
        "That code isn't right, or it's used up. Check the email, or send a new email for a new code.",
    });
    expect(await db.select().from(authSessions)).toEqual([]);
  });

  it("refuses an email no Player has, creating no Player", async () => {
    const result = await signInBrowserWithCode({
      email: "stranger@example.com",
      code: "123456",
      headers: createBrowser(auth.handler).headers(),
    });

    expect(result).toEqual({
      ok: false,
      error:
        "That code isn't right, or it's used up. Check the email, or send a new email for a new code.",
    });
    expect(await db.select().from(players)).toEqual([]);
  });
});

describe("signInBrowserWithCode, when sign-in fails for another reason", () => {
  it.each([
    new Error("Postgres is down"),
    Object.assign(new Error("Not Better Auth's"), {
      body: { code: "INVALID_OTP" },
    }),
    new APIError("INTERNAL_SERVER_ERROR"),
    new APIError("BAD_REQUEST", { message: "Postgres is down", code: "OTHER" }),
  ])("throws %s rather than blaming the code", async (failure) => {
    vi.spyOn(auth.api, "signInEmailOTP").mockRejectedValueOnce(failure);

    await expect(
      signInBrowserWithCode({
        email: "pat@example.com",
        code: "123456",
        headers: createBrowser(auth.handler).headers(),
      }),
    ).rejects.toBe(failure);
  });
});

describe("The code endpoints, called directly", () => {
  it.each([
    "/email-otp/send-verification-otp",
    "/email-otp/check-verification-otp",
    "/email-otp/verify-email",
    "/email-otp/request-password-reset",
    "/forget-password/email-otp",
    "/email-otp/reset-password",
    "/email-otp/request-email-change",
    "/email-otp/change-email",
  ])("answer %s with Not Found, minting no code for a Player", async (path) => {
    await insertPlayer("pat@example.com");

    const response = await createBrowser(auth.handler).postJson(
      `/api/auth${path}`,
      { email: "pat@example.com", type: "sign-in", otp: "123456" },
    );

    expect(response.status).toBe(404);
    expect(sent).toEqual([]);
    expect(await db.select().from(authVerifications)).toEqual([]);
  });

  it("refuse to sign in a stranger, creating no Player", async () => {
    const browser = createBrowser(auth.handler);

    const response = await signInAtEndpoint(
      browser,
      "stranger@example.com",
      "123456",
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: "INVALID_OTP" });
    expect(await signedInPlayerId(browser)).toBeNull();
    expect(await db.select().from(players)).toEqual([]);
  });

  it("refuse a stranger who holds a code the server minted, creating no Player", async () => {
    const browser = createBrowser(auth.handler);
    const otp = await auth.api.createVerificationOTP({
      body: { email: "stranger@example.com", type: "sign-in" },
      headers: browser.headers(),
    });

    const response = await signInAtEndpoint(
      browser,
      "stranger@example.com",
      otp,
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: "INVALID_OTP" });
    expect(await signedInPlayerId(browser)).toBeNull();
    expect(await db.select().from(players)).toEqual([]);
  });

  it("send no email to a stranger asking through the sign-in form's endpoint", async () => {
    await insertPlayer("pat@example.com");

    await askForSignInEmail("stranger@example.com");

    expect(sent).toEqual([]);
    expect(
      await db
        .select()
        .from(authVerifications)
        .where(
          eq(authVerifications.identifier, "sign-in-otp-stranger@example.com"),
        ),
    ).toEqual([]);
  });
});
