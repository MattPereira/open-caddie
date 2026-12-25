import { oneTap } from "better-auth/plugins/one-tap";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { authAccounts, players } from "@/db/schema";
import { serverCall } from "@/test/auth-api";
import { createBrowser } from "@/test/browser";
import { createFixtures } from "@/test/fixtures";
import {
  forgedGoogleIdToken,
  googleIdToken,
  signInWithGoogle,
  signedInAs,
  signedInPlayerId,
  stubGoogleKeys,
  tapGoogle,
} from "@/test/fixtures/sign-in";
import { insertPlayer } from "@/test/players";
import { auth } from "./better-auth";
import { lastSignInMethod } from "./last-sign-in-method";

const PAT = { sub: "google-pat", email: "pat@example.com" };

function storedAccounts() {
  return db
    .select({
      userId: authAccounts.userId,
      providerId: authAccounts.providerId,
      accountId: authAccounts.accountId,
    })
    .from(authAccounts);
}

describe("Google One Tap's endpoint", () => {
  const fixtures = createFixtures();

  beforeEach(() => {
    vi.stubEnv("AUTH_SECRET", "test-secret");
    stubGoogleKeys();
  });

  it("is the only one the plugin has, so one it adds needs a decision", () => {
    expect(Object.values(oneTap().endpoints).map(({ path }) => path)).toEqual([
      "/one-tap/callback",
    ]);
  });

  it("signs in a linked Google account's Player, whatever its email says", async () => {
    const playerId = await insertPlayer("pat@example.com");
    const link = {
      userId: playerId,
      providerId: "google",
      accountId: "google-pat",
    };
    await db.insert(authAccounts).values(link);
    const browser = createBrowser(auth.handler);

    const response = await tapGoogle(
      browser,
      googleIdToken({
        sub: "google-pat",
        email: "pat.since@example.com",
        email_verified: false,
      }),
    );

    expect(response.status).toBe(200);
    expect(await signedInPlayerId(browser)).toBe(playerId);
    expect(await storedAccounts()).toEqual([link]);
  });

  it("links the Player whose email Google verified, matching it in any case", async () => {
    const playerId = await insertPlayer("pat@example.com");
    const browser = createBrowser(auth.handler);

    const response = await tapGoogle(
      browser,
      googleIdToken({ sub: "google-pat", email: "Pat@Example.com" }),
    );

    expect(response.status).toBe(200);
    expect(await signedInPlayerId(browser)).toBe(playerId);
    expect(await storedAccounts()).toEqual([
      { userId: playerId, providerId: "google", accountId: "google-pat" },
    ]);
  });

  it("refuses someone who isn't a Player, naming the email and creating no Player", async () => {
    const browser = createBrowser(auth.handler);

    const response = await tapGoogle(
      browser,
      googleIdToken({ sub: "google-stranger", email: "Stranger@Example.com" }),
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      code: "AccessDenied",
      message: "No Player has this Google account.",
      email: "stranger@example.com",
    });
    expect(await signedInPlayerId(browser)).toBeNull();
    expect(lastSignInMethod(browser.headers())).toBeNull();
    expect(await db.select().from(players)).toEqual([]);
    expect(await storedAccounts()).toEqual([]);
  });

  it("refuses a server call for someone who isn't a Player", async () => {
    await expect(
      serverCall("/one-tap/callback")({
        headers: createBrowser(auth.handler).headers(),
        body: {
          idToken: googleIdToken({
            sub: "google-stranger",
            email: "stranger@example.com",
          }),
        },
      }),
    ).rejects.toThrow("No Player has this Google account.");
    expect(await db.select().from(players)).toEqual([]);
  });

  it.each([false, "true", undefined])(
    "refuses a Player's email that Google hasn't verified: %s",
    async (emailVerified) => {
      await insertPlayer("pat@example.com");
      const browser = createBrowser(auth.handler);

      const response = await tapGoogle(
        browser,
        googleIdToken({ ...PAT, email_verified: emailVerified }),
      );

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({
        code: "GOOGLE_EMAIL_NOT_VERIFIED",
        message: "Google hasn't verified this account's email.",
        email: "pat@example.com",
      });
      expect(await signedInPlayerId(browser)).toBeNull();
      expect(await storedAccounts()).toEqual([]);
    },
  );

  it.each([
    { token: "forged", idToken: () => forgedGoogleIdToken(PAT) },
    {
      token: "made for another app",
      idToken: () => googleIdToken({ ...PAT, aud: "another-client" }),
    },
    {
      token: "expired",
      idToken: () => googleIdToken({ ...PAT, exp: 1_700_000_000 }),
    },
  ])("refuses a token that is $token", async ({ idToken }) => {
    await insertPlayer("pat@example.com");
    const browser = createBrowser(auth.handler);

    const response = await tapGoogle(browser, idToken());

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      message: "invalid id token",
    });
    expect(await signedInPlayerId(browser)).toBeNull();
    expect(await storedAccounts()).toEqual([]);
  });

  it("is remembered as Google, like the Google button", async () => {
    await insertPlayer("pat@example.com");
    const byButton = createBrowser(auth.handler);
    const byTap = createBrowser(auth.handler);

    await signInWithGoogle(byButton, PAT);
    await tapGoogle(byTap, googleIdToken(PAT));

    expect(lastSignInMethod(byButton.headers())).toBe("google");
    expect(lastSignInMethod(byTap.headers())).toBe("google");
  });

  it("clears the signed-out guard as it signs in", async () => {
    const playerId = await insertPlayer("pat@example.com");
    const browser = createBrowser(auth.handler);
    browser.cookies.set("signed-out", "1");

    await tapGoogle(browser, googleIdToken(PAT));

    expect(browser.cookies.has("signed-out")).toBe(false);
    expect(await signedInPlayerId(browser)).toBe(playerId);
  });

  it("refuses a Platform Admin viewing the app as a Player, linking nothing", async () => {
    const admin = await fixtures.player({ platformAdmin: true });
    const viewed = await fixtures.player();
    await insertPlayer("pat@example.com");
    const browser = await signedInAs(admin.id);
    await browser.postJson("/api/auth/admin/impersonate-user", {
      userId: viewed.id,
    });

    const response = await tapGoogle(browser, googleIdToken(PAT));

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      message: "You can't do this while viewing the app as a Player.",
    });
    expect(await signedInPlayerId(browser)).toBe(viewed.id);
    expect(await storedAccounts()).toEqual([]);
  });
});
