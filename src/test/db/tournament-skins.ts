import { eq } from "drizzle-orm";

import { db } from "@/db";
import { rounds } from "@/db/schema";

export async function sitOutOfTournamentSkins(roundId: number) {
  // oxlint-disable-next-line local/round-table-writes
  const update = db.update(rounds);
  await update
    .set({ playsTournamentSkins: false })
    .where(eq(rounds.id, roundId));
}
