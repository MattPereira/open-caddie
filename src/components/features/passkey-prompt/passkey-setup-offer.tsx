import { getSession } from "@/auth";
import { listPasskeys } from "@/lib/auth/passkeys";
import { PasskeySetupRow } from "./passkey-setup-row";

export async function PasskeySetupOffer() {
  const signedIn = await getSession();
  if (!signedIn || signedIn.session.impersonatedBy) return null;
  const passkeys = await listPasskeys(signedIn.user.id);
  return passkeys.length === 0 ? (
    <PasskeySetupRow playerId={signedIn.user.id} />
  ) : null;
}
