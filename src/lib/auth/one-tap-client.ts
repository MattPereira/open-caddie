import { createAuthClient } from "better-auth/client";

import { ONE_TAP_PATH } from "./one-tap-path";

const client = createAuthClient();

const FAILED = "FAILED";

export type GoogleTokenResult =
  | { ok: true }
  | { ok: false; code: string; email: string | undefined };

type Refusal = { code?: string; email?: string };

async function refusalOfToken(idToken: string): Promise<Refusal | null> {
  try {
    const { error } = await client.$fetch<unknown, Refusal>(ONE_TAP_PATH, {
      method: "POST",
      body: { idToken },
    });
    return error;
  } catch {
    return {};
  }
}

export async function signInWithGoogleToken(
  idToken: string,
): Promise<GoogleTokenResult> {
  const refusal = await refusalOfToken(idToken);
  if (!refusal) return { ok: true };
  return { ok: false, code: refusal.code ?? FAILED, email: refusal.email };
}
