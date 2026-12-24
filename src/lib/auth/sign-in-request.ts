import { auth } from "./better-auth";
import { LIMITED_CODE, LIMITED_MESSAGE } from "./limited";
import { refusalOf, type Refusals } from "./refusal";
import type { SignInResult } from "./sign-in-code";

const REFUSALS: Refusals = new Map([[LIMITED_CODE, LIMITED_MESSAGE]]);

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
    const refusal = refusalOf(error, REFUSALS);
    if (refusal) return { ok: false, error: refusal };
    throw error;
  }
}
