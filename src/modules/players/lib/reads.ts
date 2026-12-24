import { cache } from "react";
import { asc, count, desc, eq, sql } from "drizzle-orm";
import { getSession } from "@/auth";
import { normalizeEmail } from "./email";
import { canEditPlayer, platformAdminSql } from "./platform-admin";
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

const profileFields = {
  id: players.id,
  firstName: players.firstName,
  lastName: players.lastName,
  username: players.username,
  image: players.image,
  platformAdmin: platformAdminSql,
};

export const getPlayerById = cache(async (id: string) => {
  const [row] = await db
    .select(profileFields)
    .from(players)
    .where(eq(players.id, id))
    .limit(1);
  return row ?? null;
});

export async function hasPlayerWithEmail(email: string): Promise<boolean> {
  const [row] = await db
    .select({ id: players.id })
    .from(players)
    .where(eq(players.email, normalizeEmail(email)))
    .limit(1);
  return row !== undefined;
}

type SessionPlayer = { id: string };

const readRequestSession = cache(async () => getSession());

export const getSignedInPlayer = cache(
  async (): Promise<SessionPlayer | null> => {
    const session = await readRequestSession();
    return session?.user?.id ? { id: session.user.id } : null;
  },
);

export async function isViewingAsPlayer(): Promise<boolean> {
  const session = await readRequestSession();
  return Boolean(session?.session.impersonatedBy);
}

export const getCurrentPlayer = cache(async () => {
  const player = await getSignedInPlayer();
  if (!player) return null;
  return getPlayerById(player.id);
});

export const getEditablePlayer = cache(async (id: string) => {
  const actor = await getCurrentPlayer();
  if (!actor || !canEditPlayer(actor, id)) return null;

  const [row] = await db
    .select({ ...profileFields, email: players.email })
    .from(players)
    .where(eq(players.id, id))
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

export const getPlayerCount = cache(async () => db.$count(players));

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
      ...profileFields,
      roundsCount: sql<number>`coalesce("rc"."value", 0)`.mapWith(Number),
      greeniesCount: sql<number>`coalesce("gc"."value", 0)`.mapWith(Number),
    })
    .from(players)
    .leftJoin(roundsCountSq, eq(roundsCountSq.playerId, players.id))
    .leftJoin(greeniesCountSq, eq(greeniesCountSq.playerId, players.id))
    .orderBy(asc(players.firstName), asc(players.lastName), asc(players.id));
});
