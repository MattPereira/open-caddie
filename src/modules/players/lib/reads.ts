import { cache } from "react";
import { asc, count, desc, eq, sql } from "drizzle-orm";
import { auth } from "@/auth";
import { normalizeEmail } from "./email";
import { db } from "@/db";
import {
  clubs,
  courses,
  greenies,
  roundSummaries,
  rounds,
  seasons,
  tournaments,
  users,
} from "@/db/schema";

const profileFields = {
  id: users.id,
  firstName: users.firstName,
  lastName: users.lastName,
  username: users.username,
  image: users.image,
  isPlatformAdmin: users.isPlatformAdmin,
};

export const getPlayerById = cache(async (id: string) => {
  const [row] = await db
    .select(profileFields)
    .from(users)
    .where(eq(users.id, id))
    .limit(1);
  return row ?? null;
});

export async function hasPlayerWithEmail(email: string): Promise<boolean> {
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, normalizeEmail(email)))
    .limit(1);
  return row !== undefined;
}

type SessionPlayer = { id: string };

export const getSignedInPlayer = cache(
  async (): Promise<SessionPlayer | null> => {
    const session = await auth();
    return session?.user?.id ? { id: session.user.id } : null;
  },
);

export const getCurrentPlayer = cache(async () => {
  const player = await getSignedInPlayer();
  if (!player) return null;
  return getPlayerById(player.id);
});

export const getEditablePlayer = cache(async (id: string) => {
  const actor = await getCurrentPlayer();
  if (!actor || (actor.id !== id && !actor.isPlatformAdmin)) return null;

  const [row] = await db
    .select({ ...profileFields, email: users.email })
    .from(users)
    .where(eq(users.id, id))
    .limit(1);
  return row ?? null;
});

export type EditablePlayer = NonNullable<
  Awaited<ReturnType<typeof getEditablePlayer>>
>;

export const getPlayerStatsById = cache(async (playerId: string) => {
  const [[row], [greeniesRow]] = await Promise.all([
    db
      .select({
        roundsCount: count(roundSummaries.roundId),
        averageStrokes: sql<
          number | null
        >`avg(${roundSummaries.totalStrokes}) filter (where ${roundSummaries.isComplete})::double precision`.mapWith(
          (value) => (value == null ? null : Number(value)),
        ),
        averagePutts: sql<
          number | null
        >`avg(${roundSummaries.totalPutts}) filter (where ${roundSummaries.hasAllPutts})::double precision`.mapWith(
          (value) => (value == null ? null : Number(value)),
        ),
      })
      .from(roundSummaries)
      .where(eq(roundSummaries.playerId, playerId)),
    db
      .select({ greeniesCount: count() })
      .from(greenies)
      .innerJoin(rounds, eq(greenies.roundId, rounds.id))
      .where(eq(rounds.playerId, playerId)),
  ]);

  const roundsCount = row?.roundsCount ?? 0;

  return {
    roundsCount,
    averageStrokes: row?.averageStrokes ?? null,
    averagePutts: row?.averagePutts ?? null,
    averageGreeniesPerRound:
      roundsCount === 0
        ? null
        : (greeniesRow?.greeniesCount ?? 0) / roundsCount,
  };
});

export const getPlayerRoundsById = cache(async (playerId: string) => {
  return db
    .select({
      id: roundSummaries.roundId,
      date: roundSummaries.date,
      courseName: courses.name,
      courseImgUrl: courses.imgUrl,
      tournamentId: roundSummaries.tournamentId,
      tournamentSeason: seasons.number,
      clubName: clubs.handle,
      totalStrokes: roundSummaries.totalStrokes,
      totalPutts: roundSummaries.totalPutts,
    })
    .from(roundSummaries)
    .innerJoin(courses, eq(roundSummaries.courseId, courses.id))
    .leftJoin(tournaments, eq(roundSummaries.tournamentId, tournaments.id))
    .leftJoin(seasons, eq(tournaments.seasonId, seasons.id))
    .leftJoin(clubs, eq(seasons.clubId, clubs.id))
    .where(eq(roundSummaries.playerId, playerId))
    .orderBy(desc(roundSummaries.date), desc(roundSummaries.roundId));
});

export const getAllPlayers = cache(async () => {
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
      id: users.id,
      firstName: users.firstName,
      lastName: users.lastName,
      username: users.username,
      image: users.image,
      isPlatformAdmin: users.isPlatformAdmin,
      roundsCount: sql<number>`coalesce("rc"."value", 0)`.mapWith(Number),
      greeniesCount: sql<number>`coalesce("gc"."value", 0)`.mapWith(Number),
    })
    .from(users)
    .leftJoin(roundsCountSq, eq(roundsCountSq.playerId, users.id))
    .leftJoin(greeniesCountSq, eq(greeniesCountSq.playerId, users.id))
    .orderBy(asc(users.firstName), asc(users.lastName), asc(users.id));
});
