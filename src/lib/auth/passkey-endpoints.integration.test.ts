import { passkey } from "@better-auth/passkey";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { authPasskeys } from "@/db/schema";
import { TEST_ORIGIN, createBrowser } from "@/test/browser";
import { addPasskey } from "@/test/fixtures/passkeys";
import { signedInAs } from "@/test/fixtures/sign-in";
import { createPasskeyAuthenticator } from "@/test/passkey-authenticator";
import { insertPlayer } from "@/test/players";
import { auth } from "./better-auth";

const USED = [
  "/passkey/generate-authenticate-options",
  "/passkey/generate-register-options",
  "/passkey/verify-authentication",
  "/passkey/verify-registration",
];

const REFUSED = [
  {
    path: "/passkey/delete-passkey",
    method: "POST",
    body: (id: string) => ({ id }),
  },
  {
    path: "/passkey/list-user-passkeys",
    method: "GET",
    body: () => undefined,
  },
  {
    path: "/passkey/update-passkey",
    method: "POST",
    body: (id: string) => ({ id, name: "Renamed" }),
  },
];

const REFUSAL = "Open Caddie doesn't use this passkey endpoint.";

describe("Better Auth's passkey endpoints", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_SECRET", "test-secret");
  });

  async function playerWithPasskey() {
    const browser = await signedInAs(await insertPlayer("pat@example.com"));
    await addPasskey(browser, createPasskeyAuthenticator());
    const [stored] = await db.select().from(authPasskeys);
    return { browser, stored };
  }

  it("are all listed in this test, so one the plugin adds needs a decision", () => {
    const pluginPaths = Object.values(passkey().endpoints).map(
      (endpoint) => endpoint.path,
    );

    expect(pluginPaths.sort()).toEqual(
      [...USED, ...REFUSED.map(({ path }) => path)].sort(),
    );
  });

  describe.each(["the Player whose passkey it is", "someone signed out"])(
    "called by %s",
    (caller) => {
      it.each(REFUSED)(
        "$path refuses, changing nothing",
        async ({ path, method, body }) => {
          const { browser: owner, stored } = await playerWithPasskey();
          const browser =
            caller === "someone signed out"
              ? createBrowser(auth.handler)
              : owner;

          const response = await browser.request(`/api/auth${path}`, {
            method,
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body(stored.id)),
          });

          expect(response.status).toBe(403);
          expect(await response.json()).toEqual({ message: REFUSAL });
          expect(await db.select().from(authPasskeys)).toEqual([stored]);
        },
      );
    },
  );

  it.each(REFUSED)(
    "$path refuses a server call, changing nothing",
    async ({ path, body }) => {
      const { browser, stored } = await playerWithPasskey();
      const endpoint = Object.values(auth.api).find((api) => api.path === path);
      if (!endpoint) throw new Error(`auth.api has no endpoint at ${path}`);
      const call = endpoint as unknown as (input: object) => Promise<unknown>;

      await expect(
        call({ headers: browser.headers(), body: body(stored.id) }),
      ).rejects.toThrow(REFUSAL);
      await expect(
        call({
          headers: new Headers({ host: new URL(TEST_ORIGIN).host }),
          body: body(stored.id),
        }),
      ).rejects.toThrow(REFUSAL);
      expect(await db.select().from(authPasskeys)).toEqual([stored]);
    },
  );
});

describe("Better Auth's endpoints that want a fresh session", () => {
  it.each([
    { path: "/list-sessions", method: "GET", body: undefined },
    {
      path: "/unlink-account",
      method: "POST",
      body: JSON.stringify({ providerId: "google" }),
    },
  ])("$path is closed", async ({ path, method, body }) => {
    vi.stubEnv("AUTH_SECRET", "test-secret");
    const browser = await signedInAs(await insertPlayer("pat@example.com"));

    const response = await browser.request(`/api/auth${path}`, {
      method,
      headers: { "content-type": "application/json" },
      body,
    });

    expect(response.status).toBe(404);
  });
});
