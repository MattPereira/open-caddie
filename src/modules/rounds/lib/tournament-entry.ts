import { and, eq, exists } from "drizzle-orm";

import type { db } from "@/db";
import { rounds, seasons, tournaments } from "@/db/schema";
import { isClubMember } from "@/modules/clubs/server";

type Reader = Pick<typeof db, "select">;

const TOURNAMENT_NOT_FOUND = "Tournament not found.";
export const ALREADY_IN_TOURNAMENT =
  "You already have a round for this tournament.";

export async function refuseTournamentEntry(
  reader: Reader,
  playerId: string,
  tournamentId: number,
  today: Date,
): Promise<string | null> {
  const [entry] = await reader
    .select({
      date: tournaments.date,
      hasRound: exists(
        reader
          .select()
          .from(rounds)
          .where(
            and(
              eq(rounds.tournamentId, tournaments.id),
              eq(rounds.playerId, playerId),
            ),
          ),
      ),
      isClubMember: isClubMember(playerId, seasons.clubId),
    })
    .from(tournaments)
    .innerJoin(seasons, eq(seasons.id, tournaments.seasonId))
    .where(eq(tournaments.id, tournamentId));
  if (!entry) return TOURNAMENT_NOT_FOUND;
  if (entry.hasRound) return ALREADY_IN_TOURNAMENT;
  if (entry.date < today) {
    return "This Tournament has already been played.";
  }
  return entry.isClubMember
    ? null
    : "Only Club Members can join this Tournament. Ask a Platform Admin to add you.";
}
