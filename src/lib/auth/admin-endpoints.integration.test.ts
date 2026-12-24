import { asc, eq } from "drizzle-orm";
import { admin } from "better-auth/plugins/admin";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { authSessions, players } from "@/db/schema";
import { TEST_ORIGIN, createBrowser, type Browser } from "@/test/browser";
import { createFixtures } from "@/test/fixtures";
import { signedInAs } from "@/test/fixtures/sign-in";
import { auth } from "./better-auth";

type Target = { id: string; sessionToken: string };

type Endpoint = {
  path: string;
  body?: (target: Target) => object;
  query?: (target: Target) => Record<string, string>;
};

const NEW_USER = {
  email: "new@example.com",
  name: "New Person",
  password: "a-long-password",
};

const userId = ({ id }: Target) => ({ userId: id });

const ENDPOINTS: Endpoint[] = [
  { path: "/admin/ban-user", body: userId },
  { path: "/admin/create-user", body: () => NEW_USER },
  { path: "/admin/get-user", query: ({ id }) => ({ id }) },
  {
    path: "/admin/has-permission",
    body: () => ({ permissions: { user: ["list"] } }),
  },
  { path: "/admin/impersonate-user", body: userId },
  { path: "/admin/list-user-sessions", body: userId },
  { path: "/admin/list-users", query: () => ({}) },
  { path: "/admin/remove-user", body: userId },
  {
    path: "/admin/revoke-user-session",
    body: ({ sessionToken }) => ({ sessionToken }),
  },
  { path: "/admin/revoke-user-sessions", body: userId },
  {
    path: "/admin/set-role",
    body: ({ id }) => ({ userId: id, role: "admin" }),
  },
  {
    path: "/admin/set-user-password",
    body: ({ id }) => ({ userId: id, newPassword: "a-long-new-password" }),
  },
  { path: "/admin/stop-impersonating", body: () => ({}) },
  { path: "/admin/unban-user", body: userId },
  {
    path: "/admin/update-user",
    body: ({ id }) => ({ userId: id, data: { name: "Hacked" } }),
  },
];

const REFUSAL = "Open Caddie doesn't use this admin endpoint.";

async function call(browser: Browser, endpoint: Endpoint, target: Target) {
  const response = endpoint.query
    ? await browser.request(
        `/api/auth${endpoint.path}?${new URLSearchParams(endpoint.query(target))}`,
      )
    : await browser.request(`/api/auth${endpoint.path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(endpoint.body?.(target)),
      });
  return { status: response.status, body: await response.json() };
}

function serverCall(path: string) {
  const endpoint = Object.values(auth.api).find((api) => api.path === path);
  if (!endpoint) throw new Error(`auth.api has no endpoint at ${path}`);
  return endpoint as unknown as (input: object) => Promise<unknown>;
}

async function storedPlayersAndSessions() {
  return {
    players: await db.select().from(players).orderBy(asc(players.id)),
    sessions: await db
      .select()
      .from(authSessions)
      .orderBy(asc(authSessions.id)),
  };
}

describe("Better Auth's admin endpoints", () => {
  const fixtures = createFixtures();

  beforeEach(() => {
    vi.stubEnv("AUTH_SECRET", "test-secret");
  });

  async function signedInTarget(): Promise<Target> {
    const target = await fixtures.player({ firstName: "Tess" });
    await signedInAs(target.id);
    const [{ sessionToken }] = await db
      .select({ sessionToken: authSessions.token })
      .from(authSessions)
      .where(eq(authSessions.userId, target.id));
    return { id: target.id, sessionToken };
  }

  const CALLERS = [
    {
      caller: "a Platform Admin",
      open: async () =>
        signedInAs((await fixtures.player({ isPlatformAdmin: true })).id),
    },
    {
      caller: "a Player who isn't a Platform Admin",
      open: async () => signedInAs((await fixtures.player()).id),
    },
    {
      caller: "someone signed out",
      open: async () => createBrowser(auth.handler),
    },
  ];

  it("are all listed in this test, so one the plugin adds needs a decision", () => {
    const pluginPaths = Object.values(admin().endpoints).map(
      (endpoint) => endpoint.path,
    );

    expect(pluginPaths.sort()).toEqual(ENDPOINTS.map(({ path }) => path));
  });

  describe.each(CALLERS)("called by $caller", ({ open }) => {
    it.each(ENDPOINTS)("$path refuses, changing nothing", async (endpoint) => {
      const target = await signedInTarget();
      const browser = await open();
      const before = await storedPlayersAndSessions();

      const result = await call(browser, endpoint, target);

      expect(result).toEqual({ status: 403, body: { message: REFUSAL } });
      expect(await storedPlayersAndSessions()).toEqual(before);
    });
  });

  it.each(ENDPOINTS)(
    "$path refuses a server call with no session, changing nothing",
    async ({ path, body, query }) => {
      const target = await signedInTarget();
      const before = await storedPlayersAndSessions();

      await expect(
        serverCall(path)({
          headers: new Headers({ host: new URL(TEST_ORIGIN).host }),
          body: body?.(target),
          query: query?.(target),
        }),
      ).rejects.toThrow(REFUSAL);
      expect(await storedPlayersAndSessions()).toEqual(before);
    },
  );
});
