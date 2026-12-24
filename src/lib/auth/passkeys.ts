import { getAuthenticatorName } from "@better-auth/passkey";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { authPasskeys } from "@/db/schema";

export async function listPasskeys(playerId: string) {
  const stored = await db
    .select({
      id: authPasskeys.id,
      aaguid: authPasskeys.aaguid,
      addedAt: authPasskeys.createdAt,
    })
    .from(authPasskeys)
    .where(eq(authPasskeys.userId, playerId))
    .orderBy(asc(authPasskeys.createdAt));
  return stored.map(({ id, aaguid, addedAt }) => ({
    id,
    name: getAuthenticatorName(aaguid) ?? "Passkey",
    addedAt,
  }));
}

export async function removePasskey(playerId: string, id: string) {
  const removed = await db
    .delete(authPasskeys)
    .where(and(eq(authPasskeys.id, id), eq(authPasskeys.userId, playerId)))
    .returning({ id: authPasskeys.id });
  return removed.length > 0
    ? { ok: true as const }
    : { ok: false as const, error: "That passkey is already gone." };
}
