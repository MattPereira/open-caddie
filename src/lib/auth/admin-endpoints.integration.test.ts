import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { authSessions, players } from "@/db/schema";
import { type Browser } from "@/test/browser";
import { createFixtures } from "@/test/fixtures";
import { signedInAs } from "@/test/fixtures/sign-in";
import { auth } from "./better-auth";

type Target = { id: string; sessionToken: string };

type Endpoint = {
  path: string;
  method?: "GET";
  body?: (target: Target) => object;
  code: string;
};

const ENDPOINTS: Endpoint[] = [
  {
    path: "/admin/set-role",
    body: ({ id }) => ({ userId: id, role: "admin" }),
    code: "YOU_ARE_NOT_ALLOWED_TO_CHANGE_USERS_ROLE",
  },
  {
    path: "/admin/get-user",
    method: "GET",
    code: "YOU_ARE_NOT_ALLOWED_TO_GET_USER",
  },
  {
    path: "/admin/list-users",
    method: "GET",
    code: "YOU_ARE_NOT_ALLOWED_TO_LIST_USERS",
  },
  {
    path: "/admin/update-user",
    body: ({ id }) => ({ userId: id, data: { name: "Hacked" } }),
    code: "YOU_ARE_NOT_ALLOWED_TO_UPDATE_USERS",
  },
  {
    path: "/admin/list-user-sessions",
    body: ({ id }) => ({ userId: id }),
    code: "YOU_ARE_NOT_ALLOWED_TO_LIST_USERS_SESSIONS",
  },
  {
    path: "/admin/ban-user",
    body: ({ id }) => ({ userId: id }),
    code: "YOU_ARE_NOT_ALLOWED_TO_BAN_USERS",
  },
  {
    path: "/admin/unban-user",
    body: ({ id }) => ({ userId: id }),
    code: "YOU_ARE_NOT_ALLOWED_TO_BAN_USERS",
  },
  {
    path: "/admin/impersonate-user",
    body: ({ id }) => ({ userId: id }),
    code: "YOU_ARE_NOT_ALLOWED_TO_IMPERSONATE_USERS",
  },
  {
    path: "/admin/revoke-user-session",
    body: ({ sessionToken }) => ({ sessionToken }),
    code: "YOU_ARE_NOT_ALLOWED_TO_REVOKE_USERS_SESSIONS",
  },
  {
    path: "/admin/revoke-user-sessions",
    body: ({ id }) => ({ userId: id }),
    code: "YOU_ARE_NOT_ALLOWED_TO_REVOKE_USERS_SESSIONS",
  },
  {
    path: "/admin/remove-user",
    body: ({ id }) => ({ userId: id }),
    code: "YOU_ARE_NOT_ALLOWED_TO_DELETE_USERS",
  },
  {
    path: "/admin/set-user-password",
    body: ({ id }) => ({ userId: id, newPassword: "a-long-new-password" }),
    code: "YOU_ARE_NOT_ALLOWED_TO_SET_USERS_PASSWORD",
  },
];

const NEW_USER = {
  email: "new@example.com",
  name: "New Person",
  password: "a-long-password",
};

async function post(browser: Browser, path: string, body: object) {
  const response = await browser.request(`/api/auth${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

async function callAs(browser: Browser, endpoint: Endpoint, target: Target) {
  if (endpoint.method === "GET") {
    const response = await browser.request(
      `/api/auth${endpoint.path}?id=${target.id}`,
    );
    return { status: response.status, body: await response.json() };
  }
  return post(browser, endpoint.path, endpoint.body?.(target) ?? {});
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

  async function storedTarget(id: string) {
    const [row] = await db
      .select({
        name: players.name,
        role: players.role,
        banned: players.banned,
      })
      .from(players)
      .where(eq(players.id, id));
    const sessions = await db
      .select({ id: authSessions.id })
      .from(authSessions)
      .where(eq(authSessions.userId, id));
    return { ...row, sessions: sessions.length };
  }

  it.each(ENDPOINTS)(
    "$path refuses a Player without the admin role, changing nothing",
    async (endpoint) => {
      const target = await signedInTarget();
      const before = await storedTarget(target.id);
      const browser = await signedInAs((await fixtures.player()).id);

      const result = await callAs(browser, endpoint, target);

      expect(result).toEqual({
        status: 403,
        body: expect.objectContaining({ code: endpoint.code }),
      });
      expect(await storedTarget(target.id)).toEqual(before);
      expect(before).toMatchObject({ role: "user", banned: false });
    },
  );

  it("lets a Platform Admin in, by the admin role", async () => {
    const target = await signedInTarget();
    const admin = await fixtures.player({ isPlatformAdmin: true });
    const browser = await signedInAs(admin.id);

    const result = await callAs(browser, ENDPOINTS[1], target);

    expect(result).toEqual({
      status: 200,
      body: expect.objectContaining({ id: target.id, role: "user" }),
    });
  });

  it("won't let a Platform Admin impersonate another Platform Admin", async () => {
    const other = await fixtures.player({ isPlatformAdmin: true });
    const admin = await fixtures.player({ isPlatformAdmin: true });
    const browser = await signedInAs(admin.id);

    const result = await post(browser, "/admin/impersonate-user", {
      userId: other.id,
    });

    expect(result).toEqual({
      status: 403,
      body: expect.objectContaining({ code: "YOU_CANNOT_IMPERSONATE_ADMINS" }),
    });
  });

  it("answers no to a Player without the admin role asking for a permission", async () => {
    const browser = await signedInAs((await fixtures.player()).id);

    const result = await post(browser, "/admin/has-permission", {
      permissions: { user: ["list"] },
    });

    expect(result).toEqual({
      status: 200,
      body: { error: null, success: false },
    });
  });

  it("refuses to stop impersonating for a Player who isn't impersonating", async () => {
    const browser = await signedInAs((await fixtures.player()).id);

    const result = await post(browser, "/admin/stop-impersonating", {});

    expect(result).toEqual({
      status: 400,
      body: { message: "You are not impersonating anyone" },
    });
  });

  describe("create-user", () => {
    const REFUSAL = {
      status: 403,
      body: { message: "Players are added through the players module." },
    };

    async function newUsers() {
      return db
        .select({ id: players.id })
        .from(players)
        .where(eq(players.email, NEW_USER.email));
    }

    it("refuses a Player without the admin role", async () => {
      const browser = await signedInAs((await fixtures.player()).id);

      expect(await post(browser, "/admin/create-user", NEW_USER)).toEqual(
        REFUSAL,
      );
      expect(await newUsers()).toEqual([]);
    });

    it("refuses a Platform Admin too", async () => {
      const admin = await fixtures.player({ isPlatformAdmin: true });
      const browser = await signedInAs(admin.id);

      expect(
        await post(browser, "/admin/create-user", {
          ...NEW_USER,
          role: "user",
        }),
      ).toEqual(REFUSAL);
      expect(await newUsers()).toEqual([]);
    });

    it("refuses a server call with no session", async () => {
      await expect(auth.api.createUser({ body: NEW_USER })).rejects.toThrow(
        "Players are added through the players module.",
      );
      expect(await newUsers()).toEqual([]);
    });
  });
});
