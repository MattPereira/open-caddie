import { addPasskey } from "@/lib/auth/passkey-client";
import { rememberPasskeyOnDevice } from "./prompt-memory";

export async function addRememberedPasskey(playerId: string) {
  const result = await addPasskey();
  if (result.ok ? result.isOnThisDevice : result.isAlreadyAdded) {
    rememberPasskeyOnDevice(playerId);
  }
  return result;
}
