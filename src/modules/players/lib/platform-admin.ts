import { eq } from "drizzle-orm";

import { db } from "@/db";
import { users } from "@/db/schema";

export async function isPlatformAdmin(playerId: string): Promise<boolean> {
  const [player] = await db
    .select({ isPlatformAdmin: users.isPlatformAdmin })
    .from(users)
    .where(eq(users.id, playerId))
    .limit(1);
  return player?.isPlatformAdmin === true;
}

export function canEditPlayer(
  actor: { id: string; isPlatformAdmin: boolean },
  playerId: string,
): boolean {
  return actor.isPlatformAdmin || actor.id === playerId;
}

export async function requirePlatformAdmin(
  playerId: string,
  error: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  return (await isPlatformAdmin(playerId))
    ? { ok: true }
    : { ok: false, error };
}
