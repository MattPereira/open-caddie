import { beforeEach, expect, it, vi } from "vitest";

const { fetchMock } = vi.hoisted(() => {
  const fetchMock = vi.fn();
  globalThis.fetch = fetchMock;
  vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
  return { fetchMock };
});

import { signInWithGoogleToken } from "./one-tap-client";

beforeEach(() => {
  fetchMock.mockReset();
});

it("sends Google's token to Better Auth", async () => {
  fetchMock.mockResolvedValue(Response.json({ token: "session" }));

  expect(await signInWithGoogleToken("google-token")).toEqual({ ok: true });

  const [url, init] = fetchMock.mock.calls[0];
  expect(new URL(String(url)).pathname).toBe("/api/auth/one-tap/callback");
  expect(init.method).toBe("POST");
  expect(JSON.parse(init.body)).toEqual({ idToken: "google-token" });
});

it("hands back why it was refused, and for which email", async () => {
  fetchMock.mockResolvedValue(
    Response.json(
      { code: "AccessDenied", email: "stranger@example.com" },
      { status: 403 },
    ),
  );

  expect(await signInWithGoogleToken("google-token")).toEqual({
    ok: false,
    code: "AccessDenied",
    email: "stranger@example.com",
  });
});

it.each([
  {
    failure: "a refusal that isn't JSON",
    answer: new Response("", { status: 500 }),
  },
  { failure: "a dropped connection", answer: new TypeError("Failed to fetch") },
])("fails without a reason on $failure", async ({ answer }) => {
  if (answer instanceof Error) fetchMock.mockRejectedValue(answer);
  else fetchMock.mockResolvedValue(answer);

  expect(await signInWithGoogleToken("google-token")).toEqual({
    ok: false,
    code: "FAILED",
    email: undefined,
  });
});
