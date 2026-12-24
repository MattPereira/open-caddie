import { APIError } from "better-auth/api";
import { auth } from "./better-auth";
import { LIMITED_CODE, LIMITED_MESSAGE } from "./limited";
import type { SignInResult } from "./sign-in-code";

export async function requestSignInEmail({
  email,
  returnTo,
  onFailure,
  headers,
}: {
  email: string;
  returnTo: string;
  onFailure: string;
  headers: Headers;
}): Promise<SignInResult> {
  try {
    await auth.api.signInMagicLink({
      body: { email, callbackURL: returnTo, errorCallbackURL: onFailure },
      headers,
    });
    return { ok: true };
  } catch (error) {
    if (error instanceof APIError && error.body?.code === LIMITED_CODE) {
      return { ok: false, error: LIMITED_MESSAGE };
    }
    throw error;
  }
}
