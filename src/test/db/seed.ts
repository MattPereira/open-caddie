import { eq } from "drizzle-orm";

import { db } from "@/db";
import { users } from "@/db/schema";

export async function markEmailVerified(playerId: string, at: Date) {
  await db
    .update(users)
    .set({ emailVerified: at })
    .where(eq(users.id, playerId));
}
