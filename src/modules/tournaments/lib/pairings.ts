import { displayName, type NamedPlayer } from "@/modules/players";

export const PAIRING_MAX_MEMBERS = 4;

type PairingMemberName = NamedPlayer & { roundId: number };

export function compareMembers(a: PairingMemberName, b: PairingMemberName) {
  return displayName(a).localeCompare(displayName(b)) || a.roundId - b.roundId;
}
