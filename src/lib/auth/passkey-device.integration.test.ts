import { beforeEach, describe, expect, it, vi } from "vitest";

import { createBrowser } from "@/test/browser";
import { addPasskey, signInWithPasskey } from "@/test/fixtures/passkeys";
import { signedInAs } from "@/test/fixtures/sign-in";
import { createPasskeyAuthenticator } from "@/test/passkey-authenticator";
import { insertPlayer } from "@/test/players";
import { handleAuthRequest } from "./handler";
import { lastSignInMethod } from "./last-sign-in-method";
import { isPasskeyDevice } from "./passkey-device";
import { listPasskeys, removePasskey } from "./passkeys";

const DEVICE_COOKIE = "passkey-on-device";

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", "test-secret");
});

async function signedInBrowser() {
  const playerId = await insertPlayer("pat@example.com");
  const browser = createBrowser(handleAuthRequest);
  for (const [name, value] of (await signedInAs(playerId)).cookies) {
    browser.cookies.set(name, value);
  }
  return { playerId, browser };
}

async function removeOnlyPasskey(playerId: string) {
  const [{ id }] = await listPasskeys(playerId);
  await removePasskey(playerId, id);
}

describe("A device's passkey", () => {
  it("is unknown after an email sign-in alone", async () => {
    const { browser } = await signedInBrowser();

    expect(isPasskeyDevice(browser.headers())).toBe(false);
  });

  it("is unknown to a browser with no cookies", () => {
    expect(isPasskeyDevice(new Headers())).toBe(false);
  });

  it("is remembered as long as a session, once added after an email sign-in", async () => {
    const { browser } = await signedInBrowser();

    const response = await addPasskey(browser, createPasskeyAuthenticator());

    expect(response.status).toBe(200);
    expect(response.headers.getSetCookie()).toContain(
      `${DEVICE_COOKIE}=1; Max-Age=34560000; Path=/; HttpOnly; SameSite=Lax`,
    );
    await browser.request("/api/auth/sign-out", { method: "POST" });
    expect(lastSignInMethod(browser.headers())).toBe("email");
    expect(isPasskeyDevice(browser.headers())).toBe(true);
  });

  it("isn't remembered when another device holds it", async () => {
    const { browser } = await signedInBrowser();

    const response = await addPasskey(
      browser,
      createPasskeyAuthenticator({ attachment: "cross-platform" }),
    );

    expect(response.status).toBe(200);
    expect(isPasskeyDevice(browser.headers())).toBe(false);
  });

  it("isn't remembered when adding it is refused", async () => {
    const { browser } = await signedInBrowser();

    const response = await addPasskey(
      browser,
      createPasskeyAuthenticator({ origin: "https://evil.test" }),
    );

    expect(await response.json()).toMatchObject({
      code: "FAILED_TO_VERIFY_REGISTRATION",
    });
    expect(isPasskeyDevice(browser.headers())).toBe(false);
  });

  it("is remembered by signing in with it", async () => {
    const { browser } = await signedInBrowser();
    const authenticator = createPasskeyAuthenticator();
    await addPasskey(browser, authenticator);
    const other = createBrowser(handleAuthRequest);

    await signInWithPasskey(other, authenticator);

    expect(other.cookies.has(DEVICE_COOKIE)).toBe(true);
  });

  it("is known from the last sign-in alone", () => {
    expect(
      isPasskeyDevice(new Headers({ cookie: "last-sign-in-method=passkey" })),
    ).toBe(true);
  });

  it("is forgotten when it was removed, along with a last sign-in by passkey", async () => {
    const { playerId, browser } = await signedInBrowser();
    const authenticator = createPasskeyAuthenticator();
    await addPasskey(browser, authenticator);
    await signInWithPasskey(browser, authenticator);
    expect(lastSignInMethod(browser.headers())).toBe("passkey");
    await removeOnlyPasskey(playerId);

    const response = await signInWithPasskey(browser, authenticator);

    expect(await response.json()).toMatchObject({ code: "PASSKEY_NOT_FOUND" });
    expect(browser.cookies.has(DEVICE_COOKIE)).toBe(false);
    expect(lastSignInMethod(browser.headers())).toBeNull();
    expect(isPasskeyDevice(browser.headers())).toBe(false);
  });

  it("is forgotten without losing a last sign-in by email", async () => {
    const { playerId, browser } = await signedInBrowser();
    const authenticator = createPasskeyAuthenticator();
    await addPasskey(browser, authenticator);
    await removeOnlyPasskey(playerId);

    await signInWithPasskey(browser, authenticator);

    expect(isPasskeyDevice(browser.headers())).toBe(false);
    expect(lastSignInMethod(browser.headers())).toBe("email");
  });

  it("stays remembered after any other refusal", async () => {
    const { browser } = await signedInBrowser();
    const authenticator = createPasskeyAuthenticator();
    await addPasskey(browser, authenticator);

    const response = await browser.postJson(
      "/api/auth/passkey/verify-authentication",
      {
        response: authenticator.authenticate({
          challenge: "AAAA",
          rpId: "localhost",
          userVerification: "required",
        }),
      },
    );

    expect(await response.json()).toMatchObject({
      code: "CHALLENGE_NOT_FOUND",
    });
    expect(isPasskeyDevice(browser.headers())).toBe(true);
  });
});
