import { cache } from "react";
import { and, asc, between, desc, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import {
  clubs,
  courses,
  greenies,
  players,
  roundSummaries,
  rounds,
  seasons,
  tournaments,
} from "@/db/schema";
import { refuseTournamentEntry } from "./tournament-entry";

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

const ACTIVE_ROUND_DAYS = 2;

export const getActiveRoundForPlayer = cache(
  async (playerId: string, today: Date) => {
    const oldestActive = new Date(today);
    oldestActive.setUTCDate(today.getUTCDate() - ACTIVE_ROUND_DAYS);
    const [row] = await db
      .select({
        roundId: roundSummaries.roundId,
        tournamentId: roundSummaries.tournamentId,
        tournamentSeason: seasons.number,
        courseId: roundSummaries.courseId,
        courseHandle: courses.handle,
        courseName: courses.name,
        courseImgUrl: courses.imgUrl,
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
          between(roundSummaries.date, oldestActive, today),
        ),
      )
      .orderBy(
        desc(roundSummaries.date),
        desc(gt(roundSummaries.recordedStrokesCount, 0)),
        desc(roundSummaries.roundId),
      )
      .limit(1);

    return row;
  },
);

export const getPlayedEventsForPlayer = cache(async (playerId: string) => {
  return db
    .select({ tournamentId: rounds.tournamentId, matchId: rounds.matchId })
    .from(rounds)
    .where(eq(rounds.playerId, playerId));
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

export async function isTournamentJoinable(
  playerId: string,
  tournamentId: number,
  today: Date,
): Promise<boolean> {
  return (
    (await refuseTournamentEntry(db, playerId, tournamentId, today)) === null
  );
}
