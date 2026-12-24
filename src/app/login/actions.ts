"use server";

import { redirect } from "next/navigation";
import {
  googleSignInUrl,
  sendSignInLink,
  signInWithCode,
  signOut,
} from "@/auth";
import type { SignInResult } from "@/lib/auth/sign-in-code";
import { normalizeEmail } from "@/modules/players";
import { hasPlayerWithEmail } from "@/modules/players/server";
import { loginPath, returnPath } from "./return-path";

const NO_PLAYER = {
  ok: false,
  error:
    "No account found for this email. Check the spelling, or try another email.",
} as const;

export async function signInWithEmail(
  email: string,
  returnTo: string,
): Promise<SignInResult> {
  const normalized = normalizeEmail(email);
  if (!(await hasPlayerWithEmail(normalized))) return NO_PLAYER;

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
  const normalized = normalizeEmail(email);
  if (!(await hasPlayerWithEmail(normalized))) return NO_PLAYER;
  const result = await signInWithCode(normalized, code);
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
