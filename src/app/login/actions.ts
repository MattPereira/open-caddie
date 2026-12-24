"use server";

import { redirect } from "next/navigation";
import {
  googleSignInUrl,
  sendSignInLink,
  signInWithCode,
  signOut,
} from "@/auth";
import { normalizeEmail } from "@/modules/players";
import { hasPlayerWithEmail } from "@/modules/players/server";
import { loginPath, returnPath } from "./return-path";

export async function signInWithEmail(
  email: string,
  returnTo: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const normalized = normalizeEmail(email);
  if (!(await hasPlayerWithEmail(normalized))) {
    return {
      ok: false,
      error:
        "No account found for this email. Check the spelling, or try another email.",
    };
  }

  await sendSignInLink(normalized, {
    returnTo,
    onFailure: loginPath(returnTo),
  });

  return { ok: true };
}

export async function signInWithEmailCode(
  email: string,
  code: string,
  returnTo: string,
): Promise<{ ok: false; error: string }> {
  const result = await signInWithCode(normalizeEmail(email), code);
  if (!result.ok) return result;
  redirect(returnPath(returnTo));
}

export async function signInWithGoogle(returnTo: string) {
  redirect(await googleSignInUrl({ returnTo, onFailure: loginPath(returnTo) }));
}

export async function signOutAction() {
  await signOut();
  redirect("/login");
}
