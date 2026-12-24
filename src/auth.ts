import { toNextJsHandler } from "better-auth/next-js";
import { headers } from "next/headers";
import { auth } from "@/lib/auth/better-auth";
import { readSession, refreshSessionCache } from "@/lib/auth/session";
import { signInWithCode as signInWithCodeFor } from "@/lib/auth/sign-in-code";

export const handlers = toNextJsHandler(auth);

export async function getSession() {
  return readSession(await headers());
}

type SignInReturn = { returnTo: string; onFailure: string };

export async function sendSignInLink(
  email: string,
  { returnTo, onFailure }: SignInReturn,
) {
  await auth.api.signInMagicLink({
    body: {
      email,
      callbackURL: returnTo,
      errorCallbackURL: onFailure,
    },
    headers: await headers(),
  });
}

export async function signInWithCode(email: string, code: string) {
  return signInWithCodeFor({ email, code, headers: await headers() });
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

export async function signOut() {
  await auth.api.signOut({ headers: await headers() });
}

export async function refreshSession() {
  await refreshSessionCache(await headers());
}
