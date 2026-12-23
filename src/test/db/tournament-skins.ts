import { eq } from "drizzle-orm";

import { db } from "@/db";
import { rounds } from "@/db/schema";

export async function sitOutOfTournamentSkins(roundId: number) {
  // oxlint-disable-next-line local/round-table-writes -- the rounds module has no write for this until #461's next ticket
  await db
    .update(rounds)
    .set({ playsTournamentSkins: false })
    .where(eq(rounds.id, roundId));
}
