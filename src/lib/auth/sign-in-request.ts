import { auth } from "./better-auth";
import { LIMITED_REFUSAL, refusalOf } from "./refusal";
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
    const refusal = refusalOf(error, LIMITED_REFUSAL);
    if (refusal) return { ok: false, error: refusal };
    throw error;
  }
}
