import { displayName, type NamedPlayer } from "@/modules/players";

export const PAIRING_MAX_MEMBERS = 4;

type PairingMemberName = NamedPlayer & { roundId: number };

const nameCollator = new Intl.Collator("en");

export function comparePairingMembers(
  a: PairingMemberName,
  b: PairingMemberName,
) {
  return (
    nameCollator.compare(displayName(a), displayName(b)) ||
    a.roundId - b.roundId
  );
}
