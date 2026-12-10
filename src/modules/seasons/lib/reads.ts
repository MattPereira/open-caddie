import { cache } from "react";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";

import { clubMembers, clubs, courses, seasons, tournaments } from "@/db/schema";
import type { PointRules } from "@/modules/clubs";
import {
  computeSeasonStandings,
  type ComputedSeasonStandings,
} from "./standings";
import { getSeasonRounds } from "@/modules/rounds/server";

// Single declaration so it can later become a Club setting on the read side.
const COUNTED_ROUND_LIMIT = 10;

export type SeasonStandings = ComputedSeasonStandings & {
  club: {
    id: number;
    handle: string;
    name: string;
  };
  season: number;
  countedRoundLimit: number;
  pointRules: PointRules;
};

/** Every Season the Club has, lowest number first, with or without Tournaments. */
export async function getClubSeasonNumbers(clubId: number) {
  const rows = await db
    .select({ number: seasons.number })
    .from(seasons)
    .where(eq(seasons.clubId, clubId))
    .orderBy(asc(seasons.number));
  return rows.map((row) => row.number);
}

export const getClubSeasons = cache(async (clubId: number) => {
  return db
    .selectDistinct({ season: seasons.number })
    .from(tournaments)
    .innerJoin(seasons, eq(tournaments.seasonId, seasons.id))
    .where(eq(seasons.clubId, clubId))
    .orderBy(desc(seasons.number));
});

export const getSeasonStandings = cache(
  async ({
    clubId,
    season,
  }: {
    clubId: number;
    season: number;
  }): Promise<SeasonStandings | null> => {
    const [[club], tournamentRows, seasonRounds, memberIds] = await Promise.all(
      [
        db
          .select({
            id: clubs.id,
            handle: clubs.handle,
            name: clubs.name,
            pointRules: clubs.pointRules,
          })
          .from(clubs)
          .where(eq(clubs.id, clubId))
          .limit(1),
        db
          .select({
            id: tournaments.id,
            date: tournaments.date,
            season: seasons.number,
            courseId: tournaments.courseId,
            courseHandle: courses.handle,
            courseName: courses.name,
          })
          .from(tournaments)
          .innerJoin(seasons, eq(tournaments.seasonId, seasons.id))
          .innerJoin(courses, eq(tournaments.courseId, courses.id))
          .where(and(eq(seasons.clubId, clubId), eq(seasons.number, season)))
          .orderBy(desc(tournaments.date), desc(tournaments.id)),
        getSeasonRounds(clubId, season),
        getClubMemberIds(clubId),
      ],
    );

    if (!club) return null;

    const pointRules = club.pointRules as PointRules;

    return {
      club: {
        id: club.id,
        handle: club.handle,
        name: club.name,
      },
      season,
      countedRoundLimit: COUNTED_ROUND_LIMIT,
      pointRules,
      ...computeSeasonStandings({
        pointRules,
        countedRoundLimit: COUNTED_ROUND_LIMIT,
        tournaments: tournamentRows,
        // Guests earn no points and take none from Club Members: the
        // Standings are computed as though their Rounds weren't played.
        rounds: seasonRounds.filter((round) => memberIds.has(round.playerId)),
      }),
    };
  },
);

async function getClubMemberIds(clubId: number) {
  const rows = await db
    .select({ playerId: clubMembers.playerId })
    .from(clubMembers)
    .where(eq(clubMembers.clubId, clubId));
  return new Set(rows.map((row) => row.playerId));
}
