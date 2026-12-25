import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { authAccounts, players } from "@/db/schema";
import { createBrowser, locationOf } from "@/test/browser";
import { insertPlayer } from "@/test/players";
import { auth } from "./better-auth";
import {
  signInWithGoogle,
  signedInAs,
  signedInPlayerId,
} from "@/test/fixtures/sign-in";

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
      email_verified: false,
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

  it.each([false, "true", undefined])(
    "refuses a Player's email that Google hasn't verified: %s",
    async (emailVerified) => {
      await insertPlayer("pat@example.com");
      const browser = createBrowser(auth.handler);

      const response = await signInWithGoogle(browser, {
        sub: "google-pat",
        email: "Pat@Example.com",
        email_verified: emailVerified,
      });

      expect(locationOf(response)).toBe(
        "/login?error=GOOGLE_EMAIL_NOT_VERIFIED&email=pat%40example.com",
      );
      expect(await signedInPlayerId(browser)).toBeNull();
      expect(await db.select().from(authAccounts)).toEqual([]);
    },
  );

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
    const started = await browser.postJson("/api/auth/sign-in/social", {
      provider: "google",
      callbackURL: "/",
      errorCallbackURL: "/login",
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
