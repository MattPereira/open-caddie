import { eq, inArray } from "drizzle-orm";
import { union } from "drizzle-orm/pg-core";

import { db } from "@/db";
import {
  availabilityEmailOptOuts,
  clubMembers,
  players,
  rounds,
  seasons,
  tournaments,
} from "@/db/schema";
import { platformAdminSql } from "@/modules/players/server";

export async function getAskedPlayers(clubId: number) {
  const asked = clubsAskingPlayers();
  return db
    .select({
      playerId: players.id,
      firstName: players.firstName,
      lastName: players.lastName,
      username: players.username,
      email: players.email,
      platformAdmin: platformAdminSql,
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

export async function getEmailRecipients(clubId: number) {
  const [asked, optedOut] = await Promise.all([
    getAskedPlayers(clubId),
    getOptedOutPlayerIds(clubId),
  ]);
  const optedIn = asked.filter(({ playerId }) => !optedOut.has(playerId));
  const recipients = optedIn.flatMap((player) => {
    const to = player.email?.trim();
    return to ? [{ ...player, to }] : [];
  });
  return {
    recipients,
    optedOutCount: asked.length - optedIn.length,
    noEmailCount: optedIn.length - recipients.length,
  };
}

export async function getOptedOutPlayerIds(
  clubId: number,
): Promise<Set<string>> {
  const optOuts = await db
    .select({ playerId: availabilityEmailOptOuts.playerId })
    .from(availabilityEmailOptOuts)
    .where(eq(availabilityEmailOptOuts.clubId, clubId));
  return new Set(optOuts.map(({ playerId }) => playerId));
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
