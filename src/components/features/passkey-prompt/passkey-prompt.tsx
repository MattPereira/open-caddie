import { getLastSignInMethod, getSession } from "@/auth";
import { passkeyOffer } from "@/lib/auth/passkey-offer";
import { PasskeyPromptScreen } from "./passkey-prompt-screen";

export async function PasskeyPrompt() {
  const offer = passkeyOffer(
    await getSession(),
    await getLastSignInMethod(),
    new Date(),
  );
  return offer ? <PasskeyPromptScreen {...offer} /> : null;
}
