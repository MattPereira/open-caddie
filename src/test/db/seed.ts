import { eq } from "drizzle-orm";

import { db } from "@/db";
import { users } from "@/db/schema";

export async function markEmailVerified(playerId: string, at: Date) {
  await db
    .update(users)
    .set({ emailVerified: at })
    .where(eq(users.id, playerId));
}

export async function readAccountFields(playerId: string) {
  const [row] = await db
    .select({
      name: users.name,
      email: users.email,
      emailVerified: users.emailVerified,
    })
    .from(users)
    .where(eq(users.id, playerId));
  return row;
}
