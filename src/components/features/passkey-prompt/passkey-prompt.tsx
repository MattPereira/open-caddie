import { getLastSignInMethod, getSession } from "@/auth";
import { passkeyOffer } from "@/lib/auth/passkey-offer";
import { PasskeyPromptDialog } from "./passkey-prompt-dialog";

export async function PasskeyPrompt() {
  const offer = passkeyOffer(
    await getSession(),
    await getLastSignInMethod(),
    new Date(),
  );
  return offer ? <PasskeyPromptDialog {...offer} /> : null;
}
