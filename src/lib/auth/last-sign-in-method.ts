import { parseCookies } from "better-auth/cookies";

export const LAST_SIGN_IN_METHOD_COOKIE = "last-sign-in-method";

export type SignInMethod = "google" | "email" | "passkey";

const METHOD_OF_PLUGIN_VALUE = new Map<string | undefined, SignInMethod>([
  ["google", "google"],
  ["magic-link", "email"],
  ["email-otp", "email"],
  ["passkey", "passkey"],
]);

export function lastSignInMethod(requestHeaders: Headers): SignInMethod | null {
  const cookieHeader = requestHeaders.get("cookie");
  if (cookieHeader === null) return null;
  const value = parseCookies(cookieHeader).get(LAST_SIGN_IN_METHOD_COOKIE);
  return METHOD_OF_PLUGIN_VALUE.get(value) ?? null;
}
