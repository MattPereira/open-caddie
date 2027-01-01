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
  const asked = clubsAskingPlayers();
  return db
    .select({
      playerId: players.id,
      firstName: players.firstName,
      lastName: players.lastName,
      username: players.username,
    })
    .from(players)
    .where(
      inArray(
        players.id,
        db
          .select({ playerId: asked.playerId })
          .from(asked)
          .where(eq(asked.clubId, clubId)),
      ),
    );
}

export function clubsAskingPlayers() {
  return union(
    db
      .select({ clubId: clubMembers.clubId, playerId: clubMembers.playerId })
      .from(clubMembers),
    db
      .select({ clubId: seasons.clubId, playerId: rounds.playerId })
      .from(rounds)
      .innerJoin(tournaments, eq(rounds.tournamentId, tournaments.id))
      .innerJoin(seasons, eq(tournaments.seasonId, seasons.id)),
  ).as("asked");
}
