import { and, eq, exists, type SQLWrapper } from "drizzle-orm";

import { db } from "@/db";
import { clubMembers } from "@/db/schema";

export function isClubMember(playerId: string, clubId: SQLWrapper) {
  return exists(
    db
      .select()
      .from(clubMembers)
      .where(
        and(eq(clubMembers.clubId, clubId), eq(clubMembers.playerId, playerId)),
      ),
  );
}
