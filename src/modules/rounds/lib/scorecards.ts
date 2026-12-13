import { and, asc, eq, type SQL } from "drizzle-orm";
import { db } from "@/db";
import {
  courseHoles,
  courses,
  greenies,
  roundScores,
  rounds,
  users,
} from "@/db/schema";

function readScoresByRounds(where: SQL) {
  return db
    .select({
      roundId: roundScores.roundId,
      hole: roundScores.hole,
      par: courseHoles.par,
      strokeIndex: courseHoles.handicap,
      strokes: roundScores.strokes,
      putts: roundScores.putts,
    })
    .from(roundScores)
    .innerJoin(rounds, eq(roundScores.roundId, rounds.id))
    .leftJoin(
      courseHoles,
      and(
        eq(courseHoles.courseId, rounds.courseId),
        eq(courseHoles.hole, roundScores.hole),
      ),
    )
    .where(where)
    .orderBy(asc(roundScores.roundId), asc(roundScores.hole));
}

function readGreeniesByRounds(where: SQL) {
  return db
    .select({
      roundId: greenies.roundId,
      hole: greenies.hole,
      feet: greenies.feet,
      inches: greenies.inches,
      roundDate: rounds.date,
      playerId: rounds.playerId,
      firstName: users.firstName,
      lastName: users.lastName,
      username: users.username,
      image: users.image,
      courseName: courses.name,
    })
    .from(greenies)
    .innerJoin(rounds, eq(greenies.roundId, rounds.id))
    .innerJoin(users, eq(rounds.playerId, users.id))
    .innerJoin(courses, eq(rounds.courseId, courses.id))
    .where(where)
    .orderBy(asc(greenies.hole), asc(greenies.feet), asc(greenies.inches));
}

export async function readScorecardsByRounds(where: SQL) {
  const [scores, roundGreenies] = await Promise.all([
    readScoresByRounds(where),
    readGreeniesByRounds(where),
  ]);
  return { scores, greenies: roundGreenies };
}

export type RoundScoreRow = Awaited<
  ReturnType<typeof readScoresByRounds>
>[number];

export type RoundGreenieRow = Awaited<
  ReturnType<typeof readGreeniesByRounds>
>[number];
