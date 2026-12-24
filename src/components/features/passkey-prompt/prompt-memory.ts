import type { PasskeyOffer } from "@/lib/auth/passkey-offer";

const SHOWN_KEY = "opencaddie:passkeyPromptShownFor";
const MAX_DECLINES = 3;

function onDeviceKey(playerId: string) {
  return `opencaddie:passkeyOnDevice:${playerId}`;
}

function declinesKey(playerId: string) {
  return `opencaddie:passkeyPromptDeclines:${playerId}`;
}

function declinesOf(playerId: string) {
  return Number(localStorage.getItem(declinesKey(playerId)));
}

export function isPromptDue({ playerId, signInId }: PasskeyOffer) {
  return (
    localStorage.getItem(onDeviceKey(playerId)) === null &&
    declinesOf(playerId) < MAX_DECLINES &&
    localStorage.getItem(SHOWN_KEY) !== signInId
  );
}

export function rememberShown(signInId: string) {
  localStorage.setItem(SHOWN_KEY, signInId);
}

export function rememberDeclined(playerId: string) {
  localStorage.setItem(declinesKey(playerId), `${declinesOf(playerId) + 1}`);
}

export function rememberPasskeyOnDevice(playerId: string) {
  localStorage.setItem(onDeviceKey(playerId), "true");
}
