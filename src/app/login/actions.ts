"use server";

import { redirect } from "next/navigation";
import { googleSignInUrl, sendSignInLink, signOut } from "@/auth";
import { normalizeEmail } from "@/modules/players";
import { hasPlayerWithEmail } from "@/modules/players/server";
import { failedSignInPath } from "./return-path";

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
    onFailure: failedSignInPath(returnTo),
  });

  return { ok: true };
}

export async function signInWithGoogle(returnTo: string) {
  redirect(
    await googleSignInUrl({ returnTo, onFailure: failedSignInPath(returnTo) }),
  );
}

export async function signOutAction() {
  await signOut();
  redirect("/login");
}
