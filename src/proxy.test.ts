import { readdirSync } from "node:fs";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { proxy } from "./proxy";

const getSignedInPlayer = vi.hoisted(() => vi.fn());
vi.mock("@/modules/players/server", () => ({ getSignedInPlayer }));

const ORIGIN = "https://opencaddie.test";

async function redirectFor(
  path: string,
  init?: { method: string; headers?: Record<string, string> },
) {
  const response = await proxy(new NextRequest(`${ORIGIN}${path}`, init));
  return response?.headers.get("location") ?? null;
}

describe("signed out", () => {
  beforeEach(() => {
    getSignedInPlayer.mockResolvedValue(null);
  });

  it("sends the home page to a bare /login", async () => {
    expect(await redirectFor("/")).toBe(`${ORIGIN}/login`);
  });

  it.each([
    "/matches",
    "/matches/5",
    "/matches/5/opengraph-image-1abc2d",
    "/tournaments/7/opengraph-image-1abc2d",
    "/clubs/a.png",
    "/players/robots.txt",
    "/login/extra",
    "/icons",
    "/api/upload",
    "/api/authors",
    "/no-such-page",
  ])("sends %s to /login, remembering it", async (path) => {
    expect(await redirectFor(path)).toBe(
      `${ORIGIN}/login?callbackUrl=${encodeURIComponent(path)}`,
    );
  });

  it("remembers the query string", async () => {
    expect(await redirectFor("/clubs/ccgc?season=2&tab=a")).toBe(
      `${ORIGIN}/login?callbackUrl=${encodeURIComponent("/clubs/ccgc?season=2&tab=a")}`,
    );
  });

  it.each([
    "/login",
    "/login?error=AccessDenied",
    "/api/auth/callback/resend",
    "/api/cron/course-scorecard-import-cleanup",
    "/opengraph-image",
    "/icon",
    "/apple-icon",
    "/pwa-icons/circle-192",
    "/manifest.webmanifest",
    "/robots.txt",
  ])("lets %s through", async (path) => {
    expect(await redirectFor(path)).toBeNull();
  });

  it("lets a Server Action call through, to refuse in its own words", async () => {
    expect(
      await redirectFor("/rounds/5/play", {
        method: "POST",
        headers: { "next-action": "7f1a49" },
      }),
    ).toBeNull();
  });

  it.each([
    ["a page request naming a Server Action", "GET", { "next-action": "7f" }],
    ["a form post naming none", "POST", undefined],
  ])("sends %s to /login", async (_request, method, headers) => {
    expect(await redirectFor("/matches/5", { method, headers })).toBe(
      `${ORIGIN}/login?callbackUrl=%2Fmatches%2F5`,
    );
  });

  it("lets every file in public/ through", async () => {
    const files = readdirSync("public", {
      recursive: true,
      withFileTypes: true,
    })
      .filter((entry) => entry.isFile())
      .map((entry) =>
        `${entry.parentPath}/${entry.name}`.replace(/^public/, ""),
      );
    expect(files).toContain("/google.svg");

    const redirected = [];
    for (const file of files) {
      if (await redirectFor(file)) redirected.push(file);
    }
    expect(redirected).toEqual([]);
  });
});

describe("signed in", () => {
  it.each(["/", "/matches/5", "/no-such-page"])(
    "lets %s through",
    async (path) => {
      getSignedInPlayer.mockResolvedValue({ id: "player-1" });

      expect(await redirectFor(path)).toBeNull();
    },
  );
});
