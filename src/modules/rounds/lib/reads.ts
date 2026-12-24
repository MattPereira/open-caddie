import { cache } from "react";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  clubs,
  courses,
  greenies,
  roundSummaries,
  rounds,
  seasons,
  tournaments,
  players,
} from "@/db/schema";

export const getLowestRounds = cache(async (limit = 10) => {
  return db
    .select({
      roundId: roundSummaries.roundId,
      date: roundSummaries.date,
      totalStrokes: roundSummaries.totalStrokes,
      courseName: courses.name,
      firstName: players.firstName,
      lastName: players.lastName,
      username: players.username,
      image: players.image,
    })
    .from(roundSummaries)
    .innerJoin(players, eq(roundSummaries.playerId, players.id))
    .innerJoin(courses, eq(roundSummaries.courseId, courses.id))
    .where(eq(roundSummaries.isComplete, true))
    .orderBy(asc(roundSummaries.totalStrokes), desc(roundSummaries.date))
    .limit(limit);
});

export const getActiveRoundForPlayer = cache(async (playerId: string) => {
  const [row] = await db
    .select({
      roundId: roundSummaries.roundId,
      tournamentId: roundSummaries.tournamentId,
      tournamentSeason: seasons.number,
      courseId: roundSummaries.courseId,
      courseHandle: courses.handle,
      courseName: courses.name,
      date: roundSummaries.date,
      isComplete: roundSummaries.isComplete,
    })
    .from(roundSummaries)
    .innerJoin(courses, eq(roundSummaries.courseId, courses.id))
    .leftJoin(tournaments, eq(roundSummaries.tournamentId, tournaments.id))
    .leftJoin(seasons, eq(tournaments.seasonId, seasons.id))
    .where(
      and(
        eq(roundSummaries.playerId, playerId),
        eq(roundSummaries.isComplete, false),
      ),
    )
    .orderBy(desc(roundSummaries.roundId))
    .limit(1);

  return row;
});

export const getClosestGreenies = cache(async (limit = 10) => {
  return db
    .select({
      roundId: greenies.roundId,
      hole: greenies.hole,
      feet: greenies.feet,
      inches: greenies.inches,
      roundDate: rounds.date,
      firstName: players.firstName,
      lastName: players.lastName,
      username: players.username,
      image: players.image,
      courseId: courses.id,
      courseHandle: courses.handle,
      courseName: courses.name,
      courseImgUrl: courses.imgUrl,
      clubName: clubs.name,
      season: seasons.number,
    })
    .from(greenies)
    .innerJoin(rounds, eq(greenies.roundId, rounds.id))
    .innerJoin(players, eq(rounds.playerId, players.id))
    .innerJoin(courses, eq(rounds.courseId, courses.id))
    .leftJoin(tournaments, eq(rounds.tournamentId, tournaments.id))
    .leftJoin(seasons, eq(tournaments.seasonId, seasons.id))
    .leftJoin(clubs, eq(seasons.clubId, clubs.id))
    .orderBy(asc(greenies.feet), asc(greenies.inches), desc(rounds.date))
    .limit(limit);
});
