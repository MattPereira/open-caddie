import type { PasskeyOffer } from "@/lib/auth/passkey-offer";

const SHOWN_KEY = "opencaddie:passkeyPromptShownFor";

function answeredKey(playerId: string) {
  return `opencaddie:passkeyPromptAnswered:${playerId}`;
}

export function isPromptDue({ playerId, signInId }: PasskeyOffer) {
  return (
    localStorage.getItem(answeredKey(playerId)) === null &&
    localStorage.getItem(SHOWN_KEY) !== signInId
  );
}

export function rememberShown(signInId: string) {
  localStorage.setItem(SHOWN_KEY, signInId);
}

export function rememberAnswered(playerId: string) {
  localStorage.setItem(answeredKey(playerId), "true");
}
