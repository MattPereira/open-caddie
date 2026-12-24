import { vi } from "vitest";

import { TEST_ORIGIN, createBrowser, type Browser } from "@/test/browser";
import { auth } from "@/lib/auth/better-auth";
import { createSignInLink } from "@/lib/auth/sign-in-link";

export function linkOf(result: Awaited<ReturnType<typeof createSignInLink>>) {
  if (!result.ok) throw new Error(result.error);
  return new URL(result.url);
}

export async function signedInAs(playerId: string) {
  const browser = createBrowser(auth.handler);
  await browser.request(
    linkOf(await createSignInLink({ playerId, origin: TEST_ORIGIN })),
  );
  return browser;
}

export async function signedInPlayerId(browser: Browser) {
  const session = await auth.api.getSession({ headers: browser.headers() });
  return session?.user.id ?? null;
}

const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";

function unsignedIdToken(claims: Record<string, unknown>) {
  const part = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${part({ alg: "RS256", typ: "JWT" })}.${part({
    iss: "https://accounts.google.com",
    aud: process.env.AUTH_GOOGLE_ID,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 3600,
    ...claims,
  })}.c2lnbmF0dXJl`;
}

export async function signInWithGoogle(
  browser: Browser,
  google: { sub: string; email: string },
  errorCallbackURL = "/login",
) {
  const started = await browser.request("/api/auth/sign-in/social", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      provider: "google",
      callbackURL: "/matches/5",
      errorCallbackURL,
    }),
  });
  const { url } = (await started.json()) as { url: string };
  const state = new URL(url).searchParams.get("state") ?? "";

  const realFetch = globalThis.fetch;
  vi.stubGlobal(
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const target = input instanceof Request ? input.url : String(input);
      if (target !== GOOGLE_TOKEN_ENDPOINT) return realFetch(input, init);
      return Response.json({
        access_token: "google-access-token",
        token_type: "Bearer",
        expires_in: 3600,
        scope: "openid email profile",
        id_token: unsignedIdToken({
          ...google,
          email_verified: true,
          name: "Pat Google",
        }),
      });
    },
  );

  return browser.request(
    `/api/auth/callback/google?${new URLSearchParams({ code: "google-code", state })}`,
  );
}
