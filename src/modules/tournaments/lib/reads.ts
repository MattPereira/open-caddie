import { cache } from "react";
import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gte,
  isNull,
  or,
} from "drizzle-orm";
import { db } from "@/db";
import {
  clubMembers,
  clubs,
  courses,
  pairingMembers,
  pairings,
  rounds,
  seasons,
  tournaments,
  users,
} from "@/db/schema";
import { startOfTodayUtc } from "@/lib/dates";
import { eventGreenies } from "@/modules/rounds";
import { getTournamentRounds } from "@/modules/rounds/server";

export const getAllTournaments = cache(async () => {
  return db
    .select({
      id: tournaments.id,
      clubId: seasons.clubId,
      clubHandle: clubs.handle,
      clubName: clubs.name,
      date: tournaments.date,
      season: seasons.number,
      seasonId: seasons.id,
      courseId: tournaments.courseId,
      courseHandle: courses.handle,
      courseName: courses.name,
      courseImgUrl: courses.imgUrl,
      playerCount: count(rounds.id).mapWith(Number),
    })
    .from(tournaments)
    .innerJoin(seasons, eq(tournaments.seasonId, seasons.id))
    .innerJoin(clubs, eq(seasons.clubId, clubs.id))
    .leftJoin(courses, eq(tournaments.courseId, courses.id))
    .leftJoin(rounds, eq(rounds.tournamentId, tournaments.id))
    .groupBy(
      tournaments.id,
      seasons.id,
      clubs.handle,
      clubs.name,
      courses.handle,
      courses.name,
      courses.imgUrl,
    )
    .orderBy(desc(tournaments.date), desc(tournaments.id));
});

export const getTournamentById = cache(async (tournamentId: number) => {
  const [[tournament], { course, rounds: tournamentRounds }] =
    await Promise.all([
      db
        .select({
          id: tournaments.id,
          clubId: seasons.clubId,
          clubHandle: clubs.handle,
          clubName: clubs.name,
          date: tournaments.date,
          season: seasons.number,
          seasonId: seasons.id,
          courseId: tournaments.courseId,
          courseHandle: courses.handle,
          courseName: courses.name,
          courseImgUrl: courses.imgUrl,
          teeId: tournaments.teeId,
        })
        .from(tournaments)
        .innerJoin(seasons, eq(tournaments.seasonId, seasons.id))
        .innerJoin(clubs, eq(seasons.clubId, clubs.id))
        .innerJoin(courses, eq(tournaments.courseId, courses.id))
        .where(eq(tournaments.id, tournamentId))
        .limit(1),
      getTournamentRounds(tournamentId),
    ]);

  if (!tournament) {
    return tournament;
  }

  return {
    ...tournament,
    course,
    rounds: tournamentRounds,
    greenies: eventGreenies(tournamentRounds),
  };
});

export const getUpcomingTournamentsForPlayer = cache(
  async (playerId: string) => {
    return db
      .select({
        id: tournaments.id,
        date: tournaments.date,
        season: seasons.number,
        clubId: seasons.clubId,
        clubName: clubs.name,
        courseId: tournaments.courseId,
        courseHandle: courses.handle,
        courseName: courses.name,
        courseImgUrl: courses.imgUrl,
      })
      .from(tournaments)
      .innerJoin(seasons, eq(tournaments.seasonId, seasons.id))
      .innerJoin(clubs, eq(seasons.clubId, clubs.id))
      .innerJoin(courses, eq(tournaments.courseId, courses.id))
      .where(
        and(
          gte(tournaments.date, startOfTodayUtc()),
          or(
            exists(
              db
                .select()
                .from(clubMembers)
                .where(
                  and(
                    eq(clubMembers.clubId, seasons.clubId),
                    eq(clubMembers.playerId, playerId),
                  ),
                ),
            ),
            exists(
              db
                .select()
                .from(rounds)
                .where(
                  and(
                    eq(rounds.tournamentId, tournaments.id),
                    eq(rounds.playerId, playerId),
                  ),
                ),
            ),
          ),
        ),
      )
      .orderBy(asc(tournaments.date), asc(tournaments.id));
  },
);

export const getAddablePlayersForTournament = cache(
  async (tournamentId: number) => {
    return db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        username: users.username,
        image: users.image,
        isPlatformAdmin: users.isPlatformAdmin,
      })
      .from(users)
      .innerJoin(tournaments, eq(tournaments.id, tournamentId))
      .leftJoin(
        rounds,
        and(
          eq(rounds.playerId, users.id),
          eq(rounds.tournamentId, tournamentId),
        ),
      )
      .where(isNull(rounds.id))
      .orderBy(asc(users.firstName), asc(users.lastName), asc(users.username));
  },
);

const getTournamentRoundPlayers = cache(async (tournamentId: number) => {
  return db
    .select({
      pairingId: pairingMembers.pairingId,
      player: {
        roundId: rounds.id,
        playerId: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        username: users.username,
        image: users.image,
      },
    })
    .from(rounds)
    .innerJoin(users, eq(users.id, rounds.playerId))
    .leftJoin(pairingMembers, eq(pairingMembers.roundId, rounds.id))
    .where(eq(rounds.tournamentId, tournamentId))
    .orderBy(asc(users.firstName), asc(users.lastName), asc(users.username));
});

export const getPairingsForTournament = cache(async (tournamentId: number) => {
  const [pairingRows, rows] = await Promise.all([
    db
      .select({ id: pairings.id, name: pairings.name })
      .from(pairings)
      .where(eq(pairings.tournamentId, tournamentId))
      .orderBy(asc(pairings.sortOrder), asc(pairings.id)),
    getTournamentRoundPlayers(tournamentId),
  ]);

  return pairingRows.map((pairing) => ({
    ...pairing,
    members: rows
      .filter((row) => row.pairingId === pairing.id)
      .map((row) => row.player),
  }));
});

export const getUnassignedRoundsForTournament = cache(
  async (tournamentId: number) => {
    const rows = await getTournamentRoundPlayers(tournamentId);
    return rows.filter((row) => row.pairingId == null).map((row) => row.player);
  },
);

export type TournamentPairing = Awaited<
  ReturnType<typeof getPairingsForTournament>
>[number];

export type TournamentPairingMember = TournamentPairing["members"][number];
