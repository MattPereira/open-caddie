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
  clubs,
  courses,
  pairingMembers,
  pairings,
  players,
  rounds,
  seasons,
  tournaments,
} from "@/db/schema";
import { getClubMemberIds, isClubMember } from "@/modules/clubs/server";
import { eventGreenies } from "@/modules/rounds";
import { platformAdminColumn } from "@/modules/players/server";
import { getTournamentRounds } from "@/modules/rounds/server";
import { comparePairingMembers } from "./pairings";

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

  const memberIds = await getClubMemberIds(tournament.clubId);

  return {
    ...tournament,
    course,
    rounds: tournamentRounds.map((round) => ({
      ...round,
      isGuest: !memberIds.has(round.playerId),
    })),
    greenies: eventGreenies(tournamentRounds),
  };
});

export const getUpcomingTournamentsForPlayer = cache(
  async (playerId: string, today: Date) => {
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
          gte(tournaments.date, today),
          or(
            isClubMember(playerId, seasons.clubId),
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
    const rows = await db
      .select({
        clubId: seasons.clubId,
        id: players.id,
        firstName: players.firstName,
        lastName: players.lastName,
        username: players.username,
        image: players.image,
        platformAdmin: platformAdminColumn,
      })
      .from(players)
      .innerJoin(tournaments, eq(tournaments.id, tournamentId))
      .innerJoin(seasons, eq(seasons.id, tournaments.seasonId))
      .leftJoin(
        rounds,
        and(
          eq(rounds.playerId, players.id),
          eq(rounds.tournamentId, tournamentId),
        ),
      )
      .where(isNull(rounds.id))
      .orderBy(
        asc(players.firstName),
        asc(players.lastName),
        asc(players.username),
      );
    if (rows.length === 0) return [];

    const memberIds = await getClubMemberIds(rows[0].clubId);
    return rows.map(({ clubId: _clubId, ...player }) => ({
      ...player,
      isGuest: !memberIds.has(player.id),
    }));
  },
);

const getTournamentRoundPlayers = cache(async (tournamentId: number) => {
  const rows = await db
    .select({
      pairingId: pairingMembers.pairingId,
      player: {
        roundId: rounds.id,
        playerId: players.id,
        firstName: players.firstName,
        lastName: players.lastName,
        username: players.username,
        image: players.image,
      },
    })
    .from(rounds)
    .innerJoin(players, eq(players.id, rounds.playerId))
    .leftJoin(pairingMembers, eq(pairingMembers.roundId, rounds.id))
    .where(eq(rounds.tournamentId, tournamentId));
  return rows.sort((a, b) => comparePairingMembers(a.player, b.player));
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

export const getTournamentSkinsPlayers = cache(async (tournamentId: number) => {
  const tournament = await getTournamentById(tournamentId);
  if (!tournament) return [];
  return tournament.rounds
    .map((round) => ({
      roundId: round.id,
      firstName: round.firstName,
      lastName: round.lastName,
      username: round.username,
      image: round.image,
      isGuest: round.isGuest,
      playsTournamentSkins: round.playsTournamentSkins,
    }))
    .sort(comparePairingMembers);
});

export type TournamentSkinsPlayer = Awaited<
  ReturnType<typeof getTournamentSkinsPlayers>
>[number];
