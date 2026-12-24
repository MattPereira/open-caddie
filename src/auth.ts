import { toNextJsHandler } from "better-auth/next-js";
import { headers } from "next/headers";
import { auth } from "@/lib/auth/better-auth";
import { handleAuthRequest } from "@/lib/auth/handler";
import { lastSignInMethod } from "@/lib/auth/last-sign-in-method";
import { oneTapClientId } from "@/lib/auth/one-tap";
import { isPasskeyDevice } from "@/lib/auth/passkey-device";
import { readSession, refreshSessionCache } from "@/lib/auth/session";
import { signInBrowserWithCode } from "@/lib/auth/sign-in-code";
import { requestSignInEmail } from "@/lib/auth/sign-in-request";
import { startViewingAs, stopViewingAs } from "@/lib/auth/view-as-player";

export const handlers = toNextJsHandler(handleAuthRequest);

export async function getSession() {
  return readSession(await headers());
}

export async function getLastSignInMethod() {
  return lastSignInMethod(await headers());
}

export async function getIsPasskeyDevice() {
  return isPasskeyDevice(await headers());
}

export async function getOneTapClientId() {
  return oneTapClientId(await headers());
}

type SignInReturn = { returnTo: string; onFailure: string };

export async function sendSignInLink(
  email: string,
  { returnTo, onFailure }: SignInReturn,
) {
  return requestSignInEmail({
    email,
    returnTo,
    onFailure,
    headers: await headers(),
  });
}

export async function signInWithCode(email: string, code: string) {
  return signInBrowserWithCode({ email, code, headers: await headers() });
}

export async function googleSignInUrl({ returnTo, onFailure }: SignInReturn) {
  const { url } = await auth.api.signInSocial({
    body: {
      provider: "google",
      callbackURL: returnTo,
      errorCallbackURL: onFailure,
    },
    headers: await headers(),
  });
  if (!url) throw new Error("Better Auth returned no Google sign-in URL");
  return url;
}

export async function startViewingAsPlayer(playerId: string) {
  return startViewingAs(playerId, await headers());
}

export async function stopViewingAsPlayer() {
  return stopViewingAs(await headers());
}

export async function signOut() {
  await auth.api.signOut({ headers: await headers() });
}

export async function refreshSession() {
  await refreshSessionCache(await headers());
}
