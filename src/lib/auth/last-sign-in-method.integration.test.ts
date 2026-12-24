import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { players } from "@/db/schema";
import { TEST_ORIGIN, createBrowser } from "@/test/browser";
import { auth } from "./better-auth";
import { lastSignInMethod } from "./last-sign-in-method";
import { createSignInLink } from "./sign-in-link";
import { linkOf, signInWithGoogle, signedInAs } from "@/test/fixtures/sign-in";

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

describe("The last sign-in method", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_SECRET", "test-secret");
  });

  it("is the email link after signing in with one, and survives signing out", async () => {
    const playerId = await insertPlayer("pat@example.com");
    const browser = await signedInAs(playerId);

    expect(lastSignInMethod(browser.headers())).toBe("email");
    await browser.request("/api/auth/sign-out", { method: "POST" });
    expect(lastSignInMethod(browser.headers())).toBe("email");
  });

  it("is Google after signing in with Google, and survives signing out", async () => {
    await insertPlayer("pat@example.com");
    const browser = createBrowser(auth.handler);

    await signInWithGoogle(browser, {
      sub: "google-pat",
      email: "pat@example.com",
    });

    expect(lastSignInMethod(browser.headers())).toBe("google");
    await browser.request("/api/auth/sign-out", { method: "POST" });
    expect(lastSignInMethod(browser.headers())).toBe("google");
  });

  it("follows the latest way in on the same browser", async () => {
    const playerId = await insertPlayer("pat@example.com");
    const browser = await signedInAs(playerId);
    await browser.request("/api/auth/sign-out", { method: "POST" });

    await signInWithGoogle(browser, {
      sub: "google-pat",
      email: "pat@example.com",
    });

    expect(lastSignInMethod(browser.headers())).toBe("google");
  });

  it("lasts as long as a session", async () => {
    const playerId = await insertPlayer("pat@example.com");
    const response = await createBrowser(auth.handler).request(
      linkOf(await createSignInLink({ playerId, origin: TEST_ORIGIN })),
    );

    const cookie = response.headers
      .getSetCookie()
      .find((setCookie) => setCookie.startsWith("last-sign-in-method="));
    expect(cookie).toMatch(/Max-Age=34560000/i);
  });

  it("isn't set for a stranger Google refused", async () => {
    const browser = createBrowser(auth.handler);

    await signInWithGoogle(browser, {
      sub: "google-stranger",
      email: "stranger@example.com",
    });

    expect(lastSignInMethod(browser.headers())).toBeNull();
  });

  it("isn't set for an email link that failed", async () => {
    const playerId = await insertPlayer("pat@example.com");
    const link = linkOf(
      await createSignInLink({ playerId, origin: TEST_ORIGIN }),
    );
    await db.delete(players).where(eq(players.id, playerId));
    const browser = createBrowser(auth.handler);

    await browser.request(link);

    expect(lastSignInMethod(browser.headers())).toBeNull();
  });
});
