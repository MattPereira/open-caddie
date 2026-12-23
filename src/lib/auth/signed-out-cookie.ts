import { SESSION_SECONDS } from "./lifetimes";

export const SIGNED_OUT_COOKIE = "signed-out";

export const SIGNED_OUT_COOKIE_ATTRIBUTES = {
  maxAge: SESSION_SECONDS,
  httpOnly: true,
  sameSite: "lax",
  path: "/",
} as const;

export function hasSignedOut(requestHeaders: Headers) {
  const cookieHeader = requestHeaders.get("cookie") ?? "";
  return cookieHeader
    .split(";")
    .some((cookie) => cookie.trim().startsWith(`${SIGNED_OUT_COOKIE}=`));
}
