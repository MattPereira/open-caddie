import { betterAuth } from "better-auth";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { authPasskeys, authSessions, players } from "@/db/schema";
import { createBrowser } from "@/test/browser";
import {
  addPasskey,
  authenticationOptions,
  registrationOptions,
  signInWithPasskey,
} from "@/test/fixtures/passkeys";
import {
  signInWithGoogle,
  signedInAs,
  signedInPlayerId,
} from "@/test/fixtures/sign-in";
import { createPasskeyAuthenticator } from "@/test/passkey-authenticator";
import { insertPlayer } from "@/test/players";
import { auth } from "./better-auth";
import { lastSignInMethod } from "./last-sign-in-method";
import { listPasskeys, removePasskey } from "./passkeys";

const DAY_MS = 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", "test-secret");
});

async function playerWithPasskey(email: string) {
  const playerId = await insertPlayer(email);
  const browser = await signedInAs(playerId);
  const authenticator = createPasskeyAuthenticator();
  const added = await addPasskey(browser, authenticator);
  expect(added.status).toBe(200);
  return { playerId, browser, authenticator };
}

async function onlySessionOf(playerId: string) {
  const sessions = await db
    .select()
    .from(authSessions)
    .where(eq(authSessions.userId, playerId));
  expect(sessions).toHaveLength(1);
  return sessions[0];
}

function lifetimeInDays(session: { expiresAt: Date; createdAt: Date }) {
  return Math.round(
    (session.expiresAt.getTime() - session.createdAt.getTime()) / DAY_MS,
  );
}

async function codeOf(response: Response) {
  return ((await response.json()) as { code?: string }).code;
}

describe("Adding a passkey", () => {
  it("stores it for the signed-in Player, under a UUID", async () => {
    const { playerId, authenticator } =
      await playerWithPasskey("pat@example.com");

    const stored = await db.select().from(authPasskeys);

    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      userId: playerId,
      credentialID: authenticator.id,
      deviceType: "multiDevice",
      backedUp: true,
      transports: "internal,hybrid",
    });
    expect(stored[0].id).toMatch(UUID);
  });

  it("asks for a passkey the login page can find with no email, unlocked by its owner", async () => {
    const browser = await signedInAs(await insertPlayer("pat@example.com"));

    const options = await registrationOptions(browser);

    expect(options.rp).toEqual({ id: "localhost", name: "Open Caddie" });
    expect(options.user.name).toBe("pat@example.com");
    expect(options.authenticatorSelection).toMatchObject({
      residentKey: "required",
      userVerification: "required",
    });
  });

  it("works however long ago the Player signed in", async () => {
    const playerId = await insertPlayer("pat@example.com");
    const browser = await signedInAs(playerId);
    await db
      .update(authSessions)
      .set({ createdAt: new Date(Date.now() - 300 * DAY_MS) });

    const response = await addPasskey(browser, createPasskeyAuthenticator());

    expect(response.status).toBe(200);
    expect(await db.select().from(authPasskeys)).toHaveLength(1);
  });

  it("names the Player's passkeys, so a device that has one makes no second", async () => {
    const { browser, authenticator } =
      await playerWithPasskey("pat@example.com");

    const { excludeCredentials } = await registrationOptions(browser);

    expect(excludeCredentials.map(({ id }) => id)).toEqual([authenticator.id]);
  });

  it("refuses a passkey another Player already has", async () => {
    const { authenticator } = await playerWithPasskey("pat@example.com");
    const other = await signedInAs(await insertPlayer("other@example.com"));

    const response = await addPasskey(other, authenticator);

    expect(response.status).toBe(500);
    expect(await codeOf(response)).toBe("FAILED_TO_VERIFY_REGISTRATION");
    expect(await db.select().from(authPasskeys)).toHaveLength(1);
  });

  it("refuses a device that didn't check who was holding it", async () => {
    const browser = await signedInAs(await insertPlayer("pat@example.com"));

    const response = await addPasskey(
      browser,
      createPasskeyAuthenticator({ checksHolder: false }),
    );

    expect(response.status).toBe(400);
    expect(await codeOf(response)).toBe("FAILED_TO_VERIFY_REGISTRATION");
    expect(await db.select().from(authPasskeys)).toEqual([]);
  });

  it("refuses someone signed out, creating no Player", async () => {
    const browser = createBrowser(auth.handler);
    const { challenge } = await authenticationOptions(browser);

    const options = await browser.request(
      "/api/auth/passkey/generate-register-options",
    );
    const response = await browser.postJson(
      "/api/auth/passkey/verify-registration",
      {
        response: createPasskeyAuthenticator().register({
          challenge,
          rp: { id: "localhost" },
          user: { name: "stranger@example.com" },
          excludeCredentials: [],
          authenticatorSelection: { residentKey: "", userVerification: "" },
        }),
        createSession: true,
      },
    );

    expect(options.status).toBe(401);
    expect(response.status).toBe(401);
    expect(await codeOf(response)).toBe("UNAUTHORIZED");
    expect(await db.select().from(players)).toEqual([]);
    expect(await db.select().from(authPasskeys)).toEqual([]);
    expect(await signedInPlayerId(browser)).toBeNull();
  });
});

describe("Signing in with a passkey", () => {
  it("signs the Player back in after logging out, clearing the signed-out guard", async () => {
    const { playerId, browser, authenticator } =
      await playerWithPasskey("pat@example.com");
    await browser.request("/api/auth/sign-out", { method: "POST" });
    expect(await signedInPlayerId(browser)).toBeNull();
    expect(browser.cookies.has("signed-out")).toBe(true);

    const response = await signInWithPasskey(browser, authenticator);

    expect(response.status).toBe(200);
    expect(await signedInPlayerId(browser)).toBe(playerId);
    expect(browser.cookies.has("signed-out")).toBe(false);
  });

  it("starts the same session Google does: 400 days, under a UUID", async () => {
    const { playerId, browser, authenticator } =
      await playerWithPasskey("pat@example.com");
    await browser.request("/api/auth/sign-out", { method: "POST" });
    await signInWithPasskey(browser, authenticator);
    const fromPasskey = await onlySessionOf(playerId);
    const passkeyCookies = [...browser.cookies.keys()].sort();
    await browser.request("/api/auth/sign-out", { method: "POST" });

    await signInWithGoogle(browser, {
      sub: "google-pat",
      email: "pat@example.com",
    });
    const fromGoogle = await onlySessionOf(playerId);

    expect(lifetimeInDays(fromPasskey)).toBe(400);
    expect(lifetimeInDays(fromGoogle)).toBe(400);
    expect(fromPasskey.id).toMatch(UUID);
    expect(Object.keys(fromPasskey)).toEqual(Object.keys(fromGoogle));
    expect(passkeyCookies).toEqual(
      expect.arrayContaining([
        "better-auth.session_data",
        "better-auth.session_token",
      ]),
    );
  });

  it("marks the passkey as the last way in, and still does after signing out", async () => {
    const { browser, authenticator } =
      await playerWithPasskey("pat@example.com");
    expect(lastSignInMethod(browser.headers())).toBe("email");
    await browser.request("/api/auth/sign-out", { method: "POST" });

    await signInWithPasskey(browser, authenticator);

    expect(lastSignInMethod(browser.headers())).toBe("passkey");
    await browser.request("/api/auth/sign-out", { method: "POST" });
    expect(lastSignInMethod(browser.headers())).toBe("passkey");
  });

  it("refuses a passkey no Player has, creating no Player and no session", async () => {
    const browser = createBrowser(auth.handler);

    const response = await signInWithPasskey(
      browser,
      createPasskeyAuthenticator(),
    );

    expect(response.status).toBe(401);
    expect(await codeOf(response)).toBe("PASSKEY_NOT_FOUND");
    expect(await signedInPlayerId(browser)).toBeNull();
    expect(lastSignInMethod(browser.headers())).toBeNull();
    expect(await db.select().from(players)).toEqual([]);
    expect(await db.select().from(authSessions)).toEqual([]);
  });

  it("refuses a removed passkey", async () => {
    const { playerId, browser, authenticator } =
      await playerWithPasskey("pat@example.com");
    const [{ id }] = await listPasskeys(playerId);
    await removePasskey(playerId, id);
    await browser.request("/api/auth/sign-out", { method: "POST" });

    const response = await signInWithPasskey(browser, authenticator);

    expect(response.status).toBe(401);
    expect(await codeOf(response)).toBe("PASSKEY_NOT_FOUND");
    expect(await signedInPlayerId(browser)).toBeNull();
  });

  it("refuses the passkey of a deleted Player, leaving none behind", async () => {
    const { playerId, authenticator } =
      await playerWithPasskey("pat@example.com");
    await db.delete(players).where(eq(players.id, playerId));

    const response = await signInWithPasskey(
      createBrowser(auth.handler),
      authenticator,
    );

    expect(response.status).toBe(401);
    expect(await db.select().from(authPasskeys)).toEqual([]);
    expect(await db.select().from(players)).toEqual([]);
  });

  it("refuses the same answer a second time", async () => {
    const { authenticator } = await playerWithPasskey("pat@example.com");
    const browser = createBrowser(auth.handler);
    const answer = {
      response: authenticator.authenticate(
        await authenticationOptions(browser),
      ),
    };
    const cookie = browser.headers().get("cookie") ?? "";
    const verify = "/api/auth/passkey/verify-authentication";
    expect((await browser.postJson(verify, answer)).status).toBe(200);
    const thief = createBrowser(auth.handler);
    for (const pair of cookie.split("; ")) {
      const separator = pair.indexOf("=");
      thief.cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
    }

    const response = await thief.postJson(verify, answer);

    expect(response.status).toBe(400);
    expect(await codeOf(response)).toBe("CHALLENGE_NOT_FOUND");
    expect(await signedInPlayerId(thief)).toBeNull();
  });
});

describe("The host a passkey belongs to", () => {
  const PREVIEW = "https://open-caddie-preview.vercel.app";

  function previewBrowser() {
    const preview = betterAuth({
      ...auth.options,
      baseURL: { allowedHosts: [new URL(PREVIEW).host, "opencaddie.app"] },
    });
    const browser = createBrowser(preview.handler);
    const onPreview = {
      host: new URL(PREVIEW).host,
      origin: PREVIEW,
    };
    return {
      ...browser,
      request: (url: string | URL, init: RequestInit = {}) =>
        browser.request(new URL(url, PREVIEW), {
          ...init,
          headers: {
            ...Object.fromEntries(new Headers(init.headers)),
            ...onPreview,
          },
        }),
      postJson: (url: string | URL, body: object) =>
        browser.request(new URL(url, PREVIEW), {
          method: "POST",
          headers: { "content-type": "application/json", ...onPreview },
          body: JSON.stringify(body),
        }),
    };
  }

  it("is the host of the request", async () => {
    expect(await authenticationOptions(previewBrowser())).toMatchObject({
      rpId: "open-caddie-preview.vercel.app",
      userVerification: "required",
    });
    expect(
      await authenticationOptions(createBrowser(auth.handler)),
    ).toMatchObject({ rpId: "localhost", userVerification: "required" });
  });

  it.each([
    { from: "that host's own origin", origin: PREVIEW, status: 200 },
    {
      from: "a site that isn't ours",
      origin: "https://evil.example",
      status: 400,
    },
  ])("takes an answer from $from with $status", async ({ origin, status }) => {
    const { playerId, authenticator } =
      await playerWithPasskey("pat@example.com");
    const browser = previewBrowser();
    const elsewhere = createPasskeyAuthenticator({ origin });
    await db
      .update(authPasskeys)
      .set(await publicKeyOf(elsewhere, playerId))
      .where(eq(authPasskeys.credentialID, authenticator.id));

    const response = await signInWithPasskey(browser, elsewhere);

    expect(response.status).toBe(status);
  });

  async function publicKeyOf(
    authenticator: ReturnType<typeof createPasskeyAuthenticator>,
    playerId: string,
  ) {
    return {
      userId: playerId,
      credentialID: authenticator.id,
      publicKey: authenticator.publicKey,
    };
  }
});

describe("A Player's passkeys", () => {
  it("lists their own, oldest first, with when and where each was added", async () => {
    const { playerId, browser, authenticator } =
      await playerWithPasskey("pat@example.com");
    await playerWithPasskey("other@example.com");
    const addedFirst = new Date("2026-03-04T12:00:00Z");
    const second = createPasskeyAuthenticator();
    await addPasskey(browser, second);
    await db
      .update(authPasskeys)
      .set({
        createdAt: addedFirst,
        aaguid: "ea9b8d66-4d01-1d21-3ce4-b6b48cb575d4",
      })
      .where(eq(authPasskeys.credentialID, second.id));

    const listed = await listPasskeys(playerId);

    const stored = await db.select().from(authPasskeys);
    const rowOf = (credentialID: string) =>
      stored.find((row) => row.credentialID === credentialID);
    expect(listed).toEqual([
      {
        id: rowOf(second.id)?.id,
        name: "Google Password Manager",
        addedAt: addedFirst,
      },
      {
        id: rowOf(authenticator.id)?.id,
        name: "Passkey",
        addedAt: rowOf(authenticator.id)?.createdAt,
      },
    ]);
  });

  it("can't be removed by another Player, and still signs in", async () => {
    const { playerId, authenticator } =
      await playerWithPasskey("pat@example.com");
    const otherId = await insertPlayer("other@example.com");
    const [{ id }] = await listPasskeys(playerId);

    const result = await removePasskey(otherId, id);

    expect(result).toEqual({
      ok: false,
      error: "That passkey is already gone.",
    });
    const browser = createBrowser(auth.handler);
    await signInWithPasskey(browser, authenticator);
    expect(await signedInPlayerId(browser)).toBe(playerId);
  });

  it("loses only the one removed", async () => {
    const { playerId, browser } = await playerWithPasskey("pat@example.com");
    await addPasskey(browser, createPasskeyAuthenticator());
    const [removed, kept] = await listPasskeys(playerId);

    expect(await removePasskey(playerId, removed.id)).toEqual({ ok: true });

    expect(await listPasskeys(playerId)).toEqual([kept]);
  });
});
