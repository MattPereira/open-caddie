import { APIError } from "better-auth/api";
import { asc, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { authAccounts, authSessions, players } from "@/db/schema";
import * as playersModule from "@/modules/players/server";
import { TEST_ORIGIN, createBrowser, type Browser } from "@/test/browser";
import { createFixtures } from "@/test/fixtures";
import { signedInAs, signedInPlayerId } from "@/test/fixtures/sign-in";
import { auth } from "./better-auth";
import { readSession } from "./session";
import { startViewingAs, stopViewingAs } from "./view-as-player";

const START = "/api/auth/admin/impersonate-user";
const STOP = "/api/auth/admin/stop-impersonating";
const SESSION_TOKEN = "better-auth.session_token";
const SESSION_CACHE = "better-auth.session_data";
const DONT_REMEMBER = "better-auth.dont_remember";
const KEPT_ADMIN_SESSION = "better-auth.admin_session";
const MINUTE_MS = 60 * 1000;

describe("Viewing the app as a Player", () => {
  const fixtures = createFixtures();

  beforeEach(() => {
    vi.stubEnv("AUTH_SECRET", "test-secret");
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function passMinutes(minutes: number) {
    vi.useFakeTimers({
      toFake: ["Date"],
      now: Date.now() + minutes * MINUTE_MS,
    });
  }

  function start(browser: Browser, playerId: string) {
    return browser.postJson(START, { userId: playerId });
  }

  function setRole(playerId: string, role: "admin" | "user") {
    return db.update(players).set({ role }).where(eq(players.id, playerId));
  }

  function sessionsOf(playerId: string) {
    return db
      .select()
      .from(authSessions)
      .where(eq(authSessions.userId, playerId));
  }

  function storedSessions() {
    return db.select().from(authSessions).orderBy(asc(authSessions.id));
  }

  async function platformAdminBrowser() {
    const { id: adminId } = await fixtures.player({ platformAdmin: true });
    return { adminId, browser: await signedInAs(adminId) };
  }

  async function viewingAsPlayer() {
    const { adminId, browser } = await platformAdminBrowser();
    const ownCookies = new Map(browser.cookies);
    const player = await fixtures.player();
    expect((await start(browser, player.id)).status).toBe(200);
    return { adminId, browser, ownCookies, player };
  }

  async function readFromEndpoint(browser: Browser) {
    return (await browser.request("/api/auth/get-session")).json();
  }

  describe("starting", () => {
    it("signs a Platform Admin in as the Player, for an hour", async () => {
      const { adminId, browser, player } = await viewingAsPlayer();

      expect(await readFromEndpoint(browser)).toMatchObject({
        session: { impersonatedBy: adminId },
        user: { id: player.id, role: "user" },
      });
      const [session] = await sessionsOf(player.id);
      const minutesLeft =
        (session.expiresAt.getTime() - Date.now()) / MINUTE_MS;
      expect(minutesLeft).toBeGreaterThan(59);
      expect(minutesLeft).toBeLessThanOrEqual(60);
    });

    it.each([
      {
        who: "a Player who isn't a Platform Admin",
        open: async () => signedInAs((await fixtures.player()).id),
        status: 403,
        code: "YOU_ARE_NOT_ALLOWED_TO_IMPERSONATE_USERS",
      },
      {
        who: "someone signed out",
        open: async () => createBrowser(auth.handler),
        status: 401,
        code: undefined,
      },
      {
        who: "a Platform Admin whose role was taken, with it still cached",
        open: async () => {
          const { adminId, browser } = await platformAdminBrowser();
          await setRole(adminId, "user");
          expect(await readFromEndpoint(browser)).toMatchObject({
            user: { role: "admin" },
          });
          return browser;
        },
        status: 403,
        code: "YOU_ARE_NOT_ALLOWED_TO_IMPERSONATE_USERS",
      },
    ])("refuses $who", async ({ open, status, code }) => {
      const browser = await open();
      const { id } = await fixtures.player();
      const before = await storedSessions();

      const response = await start(browser, id);

      expect(response.status).toBe(status);
      const body = await response.text();
      expect(body ? JSON.parse(body).code : undefined).toBe(code);
      expect(await storedSessions()).toEqual(before);
    });

    it("refuses to view as another Platform Admin, or as oneself", async () => {
      const { adminId, browser } = await platformAdminBrowser();
      const other = await fixtures.player({ platformAdmin: true });

      for (const id of [other.id, adminId]) {
        const response = await start(browser, id);

        expect(response.status).toBe(403);
        expect(await response.json()).toMatchObject({
          code: "YOU_CANNOT_IMPERSONATE_ADMINS",
        });
      }
      expect(await sessionsOf(other.id)).toEqual([]);
      expect(await signedInPlayerId(browser)).toBe(adminId);
    });
  });

  describe("while viewing", () => {
    const REFUSAL = "You can't do this while viewing the app as a Player.";

    it("never reads the Platform Admin's own cached session", async () => {
      const { browser, ownCookies, player } = await viewingAsPlayer();
      browser.cookies.set(SESSION_CACHE, ownCookies.get(SESSION_CACHE) ?? "");

      expect(await readFromEndpoint(browser)).toMatchObject({
        user: { id: player.id, role: "user" },
      });
    });

    it("ends when the Player becomes a Platform Admin, whatever the cookies hold", async () => {
      const { browser, player } = await viewingAsPlayer();
      const cookies = new Map(browser.cookies);
      expect(cookies.has(SESSION_CACHE)).toBe(true);
      await setRole(player.id, "admin");

      expect(await readSession(browser.headers())).toBeNull();
      expect(await sessionsOf(player.id)).toEqual([]);

      await setRole(player.id, "user");
      expect([...browser.cookies]).toEqual([...cookies]);
      expect(await readFromEndpoint(browser)).toBeNull();
    });

    it("can't start another, even once the Player is a Platform Admin", async () => {
      const { browser, player } = await viewingAsPlayer();
      const other = await fixtures.player();

      for (const role of ["user", "admin"] as const) {
        await setRole(player.id, role);
        const response = await start(browser, other.id);

        expect(response.status).toBe(403);
        expect(await response.json()).toEqual({ message: REFUSAL });
      }
      expect(await sessionsOf(other.id)).toEqual([]);
    });

    it("can't change who is a Platform Admin", async () => {
      const { adminId, browser, player } = await viewingAsPlayer();

      const update = await browser.postJson("/api/auth/update-user", {
        role: "admin",
      });
      expect(update.status).toBe(400);
      expect(await update.json()).toMatchObject({
        message: "role is not allowed to be set",
      });

      const actorId = (await readSession(browser.headers()))?.user.id ?? "";
      const values = {
        email: "someone@example.com",
        firstName: "Some",
        lastName: "One",
        username: "",
        image: "",
      };
      await playersModule.updatePlayer(actorId, {
        ...values,
        id: player.id,
        platformAdmin: true,
      });
      expect(
        await playersModule.updatePlayer(actorId, {
          ...values,
          id: adminId,
          platformAdmin: false,
        }),
      ).toEqual({ ok: false, error: "You can only edit your own profile." });
      expect(
        await playersModule.createPlayer(actorId, {
          ...values,
          platformAdmin: true,
        }),
      ).toEqual({
        ok: false,
        error: "Only Platform Admins can add Platform Admins.",
      });

      expect(await playersModule.hasPlatformAdminRole(player.id)).toBe(false);
      expect(await playersModule.hasPlatformAdminRole(adminId)).toBe(true);
    });

    it.each([
      { path: "/passkey/generate-register-options", method: "GET" },
      { path: "/passkey/verify-registration", method: "POST", body: {} },
      {
        path: "/link-social",
        method: "POST",
        body: { provider: "google", callbackURL: "/" },
      },
    ])(
      "can't leave behind a way to sign in: $path",
      async ({ path, method, body }) => {
        const { browser } = await viewingAsPlayer();

        const response = await browser.request(`/api/auth${path}`, {
          method,
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });

        expect(response.status).toBe(403);
        expect(await response.json()).toEqual({ message: REFUSAL });
        expect(await db.select().from(authAccounts)).toEqual([]);
      },
    );

    it("ends by itself after an hour", async () => {
      const { browser, player } = await viewingAsPlayer();

      passMinutes(59);
      expect(await signedInPlayerId(browser)).toBe(player.id);

      passMinutes(2);
      expect(await readFromEndpoint(browser)).toBeNull();
      expect(await sessionsOf(player.id)).toEqual([]);
    });

    it("can't be renewed past the hour by dropping a cookie", async () => {
      const { browser, player } = await viewingAsPlayer();
      const [{ expiresAt }] = await sessionsOf(player.id);
      expect(browser.cookies.delete(DONT_REMEMBER)).toBe(true);

      passMinutes(30);
      expect(await readFromEndpoint(browser)).toMatchObject({
        user: { id: player.id },
      });
      expect((await sessionsOf(player.id))[0].expiresAt).toEqual(expiresAt);

      passMinutes(31);
      expect(await readFromEndpoint(browser)).toBeNull();
    });
  });

  describe("stopping", () => {
    it("restores the Platform Admin's own session and ends the Player's", async () => {
      const { adminId, browser, ownCookies, player } = await viewingAsPlayer();

      const response = await browser.postJson(STOP, {});

      expect(response.status).toBe(200);
      expect(browser.cookies.get(SESSION_TOKEN)).toBe(
        ownCookies.get(SESSION_TOKEN),
      );
      expect([...browser.cookies.keys()].sort()).toEqual(
        [...ownCookies.keys()].sort(),
      );
      expect(await sessionsOf(player.id)).toEqual([]);
      const session = await readFromEndpoint(browser);
      expect(session).toMatchObject({ user: { id: adminId, role: "admin" } });
      expect(session.session.impersonatedBy).toBeNull();
    });

    it("restores a Platform Admin whose role was taken meanwhile without it", async () => {
      const { adminId, browser } = await viewingAsPlayer();
      await setRole(adminId, "user");

      await browser.postJson(STOP, {});

      expect(await readFromEndpoint(browser)).toMatchObject({
        user: { id: adminId, role: "user" },
      });
    });

    it("refuses someone who isn't viewing as a Player", async () => {
      const { adminId, browser } = await platformAdminBrowser();

      const response = await browser.postJson(STOP, {});

      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({
        message: "You are not impersonating anyone",
      });
      expect(await signedInPlayerId(browser)).toBe(adminId);
    });

    it("signs the Platform Admin out too when they log out instead", async () => {
      const { adminId, browser, player } = await viewingAsPlayer();

      const response = await browser.postJson("/api/auth/sign-out", {});

      expect(await sessionsOf(adminId)).toEqual([]);
      expect(await sessionsOf(player.id)).toEqual([]);
      expect(
        response.headers
          .getSetCookie()
          .filter((cookie) => cookie.startsWith(KEPT_ADMIN_SESSION)),
      ).toEqual([
        `${KEPT_ADMIN_SESSION}=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax`,
      ]);
    });

    it("leaves an ordinary log out as it was", async () => {
      const { browser } = await platformAdminBrowser();

      const response = await browser.postJson("/api/auth/sign-out", {});

      expect(response.status).toBe(200);
      expect(await storedSessions()).toEqual([]);
    });
  });

  describe("from the app", () => {
    it("starts for a Platform Admin", async () => {
      const { adminId, browser } = await platformAdminBrowser();
      const { id } = await fixtures.player();

      expect(await startViewingAs(id, browser.headers())).toEqual({ ok: true });

      expect(await sessionsOf(id)).toMatchObject([{ impersonatedBy: adminId }]);
    });

    it("says why it refused", async () => {
      const { browser } = await platformAdminBrowser();
      const player = await fixtures.player();
      const other = await fixtures.player({ platformAdmin: true });

      expect(
        await startViewingAs(
          player.id,
          (await signedInAs(player.id)).headers(),
        ),
      ).toEqual({
        ok: false,
        error: "Only Platform Admins can view the app as a Player.",
      });
      expect(await startViewingAs(other.id, browser.headers())).toEqual({
        ok: false,
        error: "You can't view the app as a Platform Admin.",
      });
      expect(await startViewingAs("nobody", browser.headers())).toEqual({
        ok: false,
        error: "Player not found.",
      });
    });

    it("throws a failure it has no words for", async () => {
      const failure = startViewingAs(
        "nobody",
        new Headers({ host: new URL(TEST_ORIGIN).host }),
      );

      await expect(failure).rejects.toBeInstanceOf(APIError);
      await expect(failure).rejects.toMatchObject({ statusCode: 401 });
    });

    it("stops, leaving only the Platform Admin's own session", async () => {
      const { adminId, browser, player } = await viewingAsPlayer();

      expect(await stopViewingAs(browser.headers())).toEqual({
        signedIn: true,
      });

      expect(await sessionsOf(player.id)).toEqual([]);
      expect(await sessionsOf(adminId)).toHaveLength(1);
    });

    it("leaves a session that was already stopped alone", async () => {
      const { adminId, browser } = await platformAdminBrowser();

      expect(await stopViewingAs(browser.headers())).toEqual({
        signedIn: true,
      });

      expect(await sessionsOf(adminId)).toHaveLength(1);
    });

    it("signs out when there is no own session to go back to", async () => {
      const { adminId, browser, player } = await viewingAsPlayer();
      await db.delete(authSessions).where(eq(authSessions.userId, adminId));

      expect(await stopViewingAs(browser.headers())).toEqual({
        signedIn: false,
      });

      expect(await sessionsOf(player.id)).toEqual([]);
    });
  });
});
