import { eq } from "drizzle-orm";

import { db } from "@/db";
import { availabilities, players } from "@/db/schema";

export async function markEmailVerified(playerId: string) {
  await db
    .update(players)
    .set({ isEmailVerified: true })
    .where(eq(players.id, playerId));
}

export async function readSignInFields(playerId: string) {
  const [row] = await db
    .select({
      name: players.name,
      email: players.email,
      isEmailVerified: players.isEmailVerified,
    })
    .from(players)
    .where(eq(players.id, playerId));
  return row;
}

export async function readRole(playerId: string) {
  const [row] = await db
    .select({ role: players.role })
    .from(players)
    .where(eq(players.id, playerId));
  return row?.role;
}

export async function storeUsernameUnchecked(
  playerId: string,
  username: string,
) {
  await db.update(players).set({ username }).where(eq(players.id, playerId));
}

export async function storeAvailabilityEntererUnchecked(
  playerId: string,
  entererId: string,
) {
  await db
    .update(availabilities)
    .set({ enteredByPlayerId: entererId })
    .where(eq(availabilities.playerId, playerId));
}

export async function readAvailabilities(playerId: string) {
  return db
    .select()
    .from(availabilities)
    .where(eq(availabilities.playerId, playerId))
    .orderBy(availabilities.day);
}
