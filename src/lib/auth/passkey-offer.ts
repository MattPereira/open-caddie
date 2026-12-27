import type { SignInMethod } from "./last-sign-in-method";

const OFFERED_FOR_MS = 60 * 60 * 1000;

type OfferSession = {
  user: { id: string };
  session: { id: string; createdAt: Date; impersonatedBy?: string | null };
};

export type PasskeyOffer = { playerId: string; signInId: string };

export function passkeyOffer(
  signedIn: OfferSession | null,
  method: SignInMethod | null,
  now: Date,
): PasskeyOffer | null {
  if (process.env.NODE_ENV === "development") return null;
  if (!signedIn || signedIn.session.impersonatedBy) return null;
  if (method === null || method === "passkey") return null;
  const { id: signInId, createdAt } = signedIn.session;
  if (now.getTime() - createdAt.getTime() >= OFFERED_FOR_MS) return null;
  return { playerId: signedIn.user.id, signInId };
}
