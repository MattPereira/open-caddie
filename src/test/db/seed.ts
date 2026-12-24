import { eq } from "drizzle-orm";

import { db } from "@/db";
import { users } from "@/db/schema";

export async function markEmailVerified(playerId: string) {
  await db
    .update(users)
    .set({ isEmailVerified: true })
    .where(eq(users.id, playerId));
}

export async function readSignInFields(playerId: string) {
  const [row] = await db
    .select({
      name: users.name,
      email: users.email,
      isEmailVerified: users.isEmailVerified,
    })
    .from(users)
    .where(eq(users.id, playerId));
  return row;
}
