import { auth, type Session } from "./better-auth";
import { hasSignedOut } from "./signed-out-cookie";

export async function readSession(
  requestHeaders: Headers,
): Promise<Session | null> {
  if (hasSignedOut(requestHeaders)) return null;
  return auth.api.getSession({ headers: requestHeaders });
}

export type RenewedSession = {
  signedIn: boolean;
  setCookies: string[];
};

export async function renewSession(
  requestHeaders: Headers,
): Promise<RenewedSession> {
  if (hasSignedOut(requestHeaders)) return { signedIn: false, setCookies: [] };
  const { headers, response } = await auth.api.getSession({
    headers: requestHeaders,
    returnHeaders: true,
  });
  return {
    signedIn: Boolean(response?.user.id),
    setCookies: headers.getSetCookie(),
  };
}

export async function refreshSessionCache(requestHeaders: Headers) {
  if (hasSignedOut(requestHeaders)) return;
  await auth.api.getSession({
    headers: requestHeaders,
    query: { disableCookieCache: true },
  });
}
