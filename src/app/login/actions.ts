"use server";

import { signIn, signOut } from "@/auth";
import { normalizeEmail } from "@/modules/players";
import { hasPlayerWithEmail } from "@/modules/players/server";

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

  await signIn("resend", {
    email: normalized,
    redirect: false,
    redirectTo: returnTo,
  });

  return { ok: true };
}

export async function signInWithGoogle(returnTo: string) {
  await signIn("google", { redirectTo: returnTo });
}

export async function signOutAction() {
  await signOut({ redirectTo: "/login" });
}
