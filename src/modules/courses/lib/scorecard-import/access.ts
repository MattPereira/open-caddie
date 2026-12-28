import { hasPlatformAdminRole } from "@/modules/players/server";

export async function canUseImport(
  actorId: string,
  { createdByPlayerId }: { createdByPlayerId: string | null },
): Promise<boolean> {
  return createdByPlayerId === actorId || hasPlatformAdminRole(actorId);
}
