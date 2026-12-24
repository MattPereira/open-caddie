import { eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { players } from "@/db/schema";
import { PLATFORM_ADMIN_ROLE } from "./platform-admin-role";

export const platformAdminSql = sql<boolean>`${players.role} = ${PLATFORM_ADMIN_ROLE}`;

export async function hasPlatformAdminRole(playerId: string): Promise<boolean> {
  const [player] = await db
    .select({ platformAdmin: platformAdminSql })
    .from(players)
    .where(eq(players.id, playerId))
    .limit(1);
  return player?.platformAdmin === true;
}

export function canEditPlayer(
  actor: { id: string; platformAdmin: boolean },
  playerId: string,
): boolean {
  return actor.platformAdmin || actor.id === playerId;
}

export async function requirePlatformAdmin(
  playerId: string,
  error: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  return (await hasPlatformAdminRole(playerId))
    ? { ok: true }
    : { ok: false, error };
}
