import { eq, type SQL } from "drizzle-orm";

import { courseScorecardImports } from "@/db/schema";
import { hasPlatformAdminRole } from "@/modules/players/server";

export async function canUseImport(
  actorId: string,
  { createdByPlayerId }: { createdByPlayerId: string | null },
): Promise<boolean> {
  return createdByPlayerId === actorId || hasPlatformAdminRole(actorId);
}

export async function usableImportsFilter(
  actorId: string,
): Promise<SQL | undefined> {
  return (await hasPlatformAdminRole(actorId))
    ? undefined
    : eq(courseScorecardImports.createdByPlayerId, actorId);
}
