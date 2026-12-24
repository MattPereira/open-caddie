import { APIError } from "better-auth/api";
import { auth } from "./better-auth";
import { typedSignInCode } from "./sign-in-code-format";

export type SignInWithCodeResult = { ok: true } | { ok: false; error: string };

const REFUSALS = new Map<string | undefined, string>([
  ["INVALID_OTP", "That code isn't right. Check the email and try again."],
  ["OTP_EXPIRED", "That code has expired. Send a new email for a new code."],
  [
    "TOO_MANY_ATTEMPTS",
    "Too many wrong tries for that code. Send a new email for a new code.",
  ],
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
}): Promise<SignInWithCodeResult> {
  try {
    await auth.api.signInEmailOTP({
      body: { email, otp: typedSignInCode(code) },
      headers,
    });
    return { ok: true };
  } catch (error) {
    const refusal = refusalOf(error);
    if (refusal) return { ok: false, error: refusal };
    throw error;
  }
}
