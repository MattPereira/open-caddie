import { APIError } from "better-auth/api";
import { auth } from "./better-auth";

export type StartViewingResult = { ok: true } | { ok: false; error: string };

const REFUSALS = new Map<string | undefined, string>([
  [
    "YOU_ARE_NOT_ALLOWED_TO_IMPERSONATE_USERS",
    "Only Platform Admins can view the app as a Player.",
  ],
  [
    "YOU_CANNOT_IMPERSONATE_ADMINS",
    "You can't view the app as a Platform Admin.",
  ],
  ["USER_NOT_FOUND", "Player not found."],
]);

export async function startViewingAs(
  playerId: string,
  headers: Headers,
): Promise<StartViewingResult> {
  try {
    await auth.api.impersonateUser({ body: { userId: playerId }, headers });
    return { ok: true };
  } catch (error) {
    const refusal =
      error instanceof APIError ? REFUSALS.get(error.body?.code) : undefined;
    if (refusal) return { ok: false, error: refusal };
    throw error;
  }
}

export async function stopViewingAs(headers: Headers) {
  const session = await auth.api.getSession({ headers });
  if (session && !session.session.impersonatedBy) return { signedIn: true };
  try {
    await auth.api.stopImpersonating({ headers });
    return { signedIn: true };
  } catch (error) {
    if (!(error instanceof APIError)) throw error;
    await auth.api.signOut({ headers });
    return { signedIn: false };
  }
}
