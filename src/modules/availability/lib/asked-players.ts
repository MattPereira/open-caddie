import { eq, inArray } from "drizzle-orm";
import { union } from "drizzle-orm/pg-core";

import { db } from "@/db";
import {
  clubMembers,
  players,
  rounds,
  seasons,
  tournaments,
} from "@/db/schema";

export async function getAskedPlayers(clubId: number) {
  const askedIds = union(
    db
      .select({ playerId: clubMembers.playerId })
      .from(clubMembers)
      .where(eq(clubMembers.clubId, clubId)),
    db
      .select({ playerId: rounds.playerId })
      .from(rounds)
      .innerJoin(tournaments, eq(rounds.tournamentId, tournaments.id))
      .innerJoin(seasons, eq(tournaments.seasonId, seasons.id))
      .where(eq(seasons.clubId, clubId)),
  );
  return db
    .select({
      playerId: players.id,
      firstName: players.firstName,
      lastName: players.lastName,
      username: players.username,
    })
    .from(players)
    .where(inArray(players.id, askedIds));
}
