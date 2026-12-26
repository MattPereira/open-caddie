import { cache } from "react";
import { asc, count, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  clubMembers,
  clubs,
  greenies,
  players,
  rounds,
  seasons,
  tournaments,
} from "@/db/schema";
import { platformAdminSql } from "@/modules/players/server";
import type { PointRules } from "./point-rules";

const getAllClubs = cache(async () => {
  return db
    .select({ id: clubs.id, handle: clubs.handle, name: clubs.name })
    .from(clubs)
    .orderBy(asc(clubs.name));
});

export const getAllClubsWithSeasons = cache(async () => {
  const [clubRows, seasonRows] = await Promise.all([
    getAllClubs(),
    db.select().from(seasons).orderBy(asc(seasons.number)),
  ]);
  return clubRows.map((club) => {
    const clubSeasons = seasonRows.filter(
      (season) => season.clubId === club.id,
    );
    return {
      ...club,
      seasons: clubSeasons,
      currentSeasonId: clubSeasons.at(-1)?.id ?? null,
    };
  });
});

export const getAllClubsFull = cache(async () => {
  const membersCountSq = db
    .select({
      clubId: clubMembers.clubId,
      value: count().as("value"),
    })
    .from(clubMembers)
    .groupBy(clubMembers.clubId)
    .as("mc");

  const tournamentsCountSq = db
    .select({
      clubId: seasons.clubId,
      value: count().as("value"),
    })
    .from(tournaments)
    .innerJoin(seasons, eq(tournaments.seasonId, seasons.id))
    .groupBy(seasons.clubId)
    .as("tc");

  const rows = await db
    .select({
      id: clubs.id,
      handle: clubs.handle,
      name: clubs.name,
      logo: clubs.logo,
      pointRules: clubs.pointRules,
      membersCount: sql<number>`coalesce("mc"."value", 0)`.mapWith(Number),
      tournamentsCount: sql<number>`coalesce("tc"."value", 0)`.mapWith(Number),
    })
    .from(clubs)
    .leftJoin(membersCountSq, eq(membersCountSq.clubId, clubs.id))
    .leftJoin(tournamentsCountSq, eq(tournamentsCountSq.clubId, clubs.id))
    .orderBy(asc(clubs.name));
  return rows.map((r) => ({
    ...r,
    pointRules: r.pointRules as PointRules,
  }));
});

export const getClubsForPlayer = cache(async (playerId: string) => {
  return db
    .select({
      id: clubs.id,
      handle: clubs.handle,
      name: clubs.name,
      logo: clubs.logo,
    })
    .from(clubMembers)
    .innerJoin(clubs, eq(clubs.id, clubMembers.clubId))
    .where(eq(clubMembers.playerId, playerId))
    .orderBy(asc(clubs.name));
});

export const getClubByHandle = cache(async (handle: string) => {
  const [row] = await db
    .select({
      id: clubs.id,
      handle: clubs.handle,
      name: clubs.name,
      logo: clubs.logo,
      pointRules: clubs.pointRules,
      countedRoundLimit: clubs.countedRoundLimit,
    })
    .from(clubs)
    .where(eq(clubs.handle, handle))
    .limit(1);

  return row
    ? {
        ...row,
        pointRules: row.pointRules as PointRules,
      }
    : null;
});

export const getClubMembersByHandle = cache(async (handle: string) => {
  const roundsCountSq = db
    .select({
      playerId: rounds.playerId,
      value: count().as("value"),
    })
    .from(rounds)
    .groupBy(rounds.playerId)
    .as("rc");

  const greeniesCountSq = db
    .select({
      playerId: rounds.playerId,
      value: count().as("value"),
    })
    .from(greenies)
    .innerJoin(rounds, eq(greenies.roundId, rounds.id))
    .groupBy(rounds.playerId)
    .as("gc");

  return db
    .select({
      id: players.id,
      firstName: players.firstName,
      lastName: players.lastName,
      username: players.username,
      image: players.image,
      platformAdmin: platformAdminSql,
      roundsCount: sql<number>`coalesce("rc"."value", 0)`.mapWith(Number),
      greeniesCount: sql<number>`coalesce("gc"."value", 0)`.mapWith(Number),
    })
    .from(clubMembers)
    .innerJoin(clubs, eq(clubMembers.clubId, clubs.id))
    .innerJoin(players, eq(clubMembers.playerId, players.id))
    .leftJoin(roundsCountSq, eq(roundsCountSq.playerId, players.id))
    .leftJoin(greeniesCountSq, eq(greeniesCountSq.playerId, players.id))
    .where(eq(clubs.handle, handle))
    .orderBy(asc(players.firstName), asc(players.lastName), asc(players.id));
});

export const getClubMemberIds = cache(
  async (clubId: number): Promise<Set<string>> => {
    const rows = await db
      .select({ playerId: clubMembers.playerId })
      .from(clubMembers)
      .where(eq(clubMembers.clubId, clubId));
    return new Set(rows.map((row) => row.playerId));
  },
);
