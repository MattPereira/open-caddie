import { APIError } from "better-auth/api";
import { auth } from "./better-auth";
import { LIMITED_CODE, LIMITED_MESSAGE } from "./limited";
import { normalizeSignInCode } from "./sign-in-code-format";

export type SignInResult = { ok: true } | { ok: false; error: string };

const REFUSALS = new Map<string | undefined, string>([
  [
    "INVALID_OTP",
    "That code isn't right, or it's used up. Check the email, or send a new email for a new code.",
  ],
  ["OTP_EXPIRED", "That code has expired. Send a new email for a new code."],
  [
    "TOO_MANY_ATTEMPTS",
    "Too many wrong tries for that code. Send a new email for a new code.",
  ],
  [LIMITED_CODE, LIMITED_MESSAGE],
]);

function refusalOf(error: unknown) {
  return error instanceof APIError ? REFUSALS.get(error.body?.code) : undefined;
}

export async function signInBrowserWithCode({
  email,
  code,
  headers,
}: {
  email: string;
  code: string;
  headers: Headers;
}): Promise<SignInResult> {
  try {
    await auth.api.signInEmailOTP({
      body: { email, otp: normalizeSignInCode(code) },
      headers,
    });
    return { ok: true };
  } catch (error) {
    const refusal = refusalOf(error);
    if (refusal) return { ok: false, error: refusal };
    throw error;
  }
}
