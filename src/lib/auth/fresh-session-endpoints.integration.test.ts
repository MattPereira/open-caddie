import { describe, expect, it, vi } from "vitest";

import { signedInAs } from "@/test/fixtures/sign-in";
import { insertPlayer } from "@/test/players";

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
    expect(await response.text()).toBe("Not Found");
  });
});
