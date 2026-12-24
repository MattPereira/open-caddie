import { cache } from "react";
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  lt,
  lte,
  sql,
  type SQL,
} from "drizzle-orm";

import { db } from "@/db";
import {
  clubs,
  courseHoles,
  courseTees,
  courses,
  players,
  roundSummaries,
  rounds,
  seasons,
  teeYardages,
  tournaments,
} from "@/db/schema";
import {
  PLAYER_INDEX_ROUND_LIMIT,
  scoreRound,
  scoreSummary,
  type HandicapSource,
} from "./round-scoring";
import { EVENT_KINDS } from "./events";
import { compareRoundsByScore } from "./ranking";
import {
  readScorecardsByRounds,
  type RoundGreenieRow,
  type RoundScoreRow,
} from "./scorecards";

type RoundBase = {
  id: number;
  playerId: string;
  date: Date;
  firstName: string | null;
  lastName: string | null;
  username: string | null;
  image: string | null;
  courseId: number;
  teeId: number;
  courseRating: string;
  courseSlope: number;
  recordedStrokesCount: number;
  recordedPuttsCount: number;
  totalStrokes: number;
  totalPutts: number;
  isComplete: boolean;
  hasAllPutts: boolean;
  scoreDifferential: number | null;
  playingHandicap: number | null;
  netStrokes: number | null;
  scores: RoundScoreRow[];
  greenies: RoundGreenieRow[];
  yards: { hole: number; yards: number }[];
};

export type TournamentRound = RoundBase & {
  kind: "tournament";
  tournamentId: number;
  playingHandicap: number;
  playsTournamentSkins: boolean;
};

export type MatchRound = RoundBase & {
  kind: "match";
  matchId: number;
  playerIndexOverride: number | null;
  playingHandicap: number;
};

type CasualRound = RoundBase & {
  kind: "casual";
  playingHandicap: null;
  netStrokes: null;
};

export type DisplayRound = TournamentRound | MatchRound | CasualRound;

export type RoundEvent =
  | Pick<TournamentRound, "kind" | "tournamentId">
  | Pick<MatchRound, "kind" | "matchId">
  | Pick<CasualRound, "kind">;

export type RoundHoleScore = Pick<
  RoundScoreRow,
  "hole" | "par" | "strokes" | "putts"
>;

export type RoundHoleGreenie = Pick<
  RoundGreenieRow,
  "hole" | "feet" | "inches"
>;

export type NetScoringRound = Pick<
  DisplayRound,
  | "kind"
  | "id"
  | "playerId"
  | "firstName"
  | "lastName"
  | "username"
  | "image"
  | "playingHandicap"
  | "recordedStrokesCount"
> & { scores: Pick<RoundHoleScore, "hole" | "strokes">[] };

export type CourseHole = { hole: number; par: number; strokeIndex: number };

export type StrokeIndexHole = Pick<CourseHole, "hole" | "strokeIndex">;

export type CourseTee = {
  id: number;
  name: string;
  color: string | null;
  rating: string;
  slope: number;
  totalYards: number | null;
};

export type RoundsRead<R extends DisplayRound> = {
  course: { holes: CourseHole[]; tees: CourseTee[] };
  rounds: R[];
};

type PriorHandicapRound = {
  id: number;
  date: Date;
  courseHandle: string;
  courseName: string;
  courseRating: string;
  courseSlope: number;
  totalStrokes: number;
  scoreDifferential: number;
  usedForPlayerIndex: boolean;
};

type HandicapDetails = {
  priorRounds: PriorHandicapRound[];
  playerIndex: number | null;
  courseHandicap: number | null;
};

const scopes = {
  tournament: {
    roundsIn: EVENT_KINDS.tournament.roundsOf,
    courseOf: EVENT_KINDS.tournament.courseOf,
  },
  match: {
    roundsIn: EVENT_KINDS.match.roundsOf,
    courseOf: EVENT_KINDS.match.courseOf,
  },
  round: {
    roundsIn: (id: number) => eq(rounds.id, id),
    courseOf: (id: number) =>
      db.select({ id: rounds.courseId }).from(rounds).where(eq(rounds.id, id)),
  },
};

type Scope = { by: keyof typeof scopes; id: number };
type CourseIdQuery = ReturnType<(typeof scopes)[Scope["by"]]["courseOf"]>;

const roundRowFields = {
  id: roundSummaries.roundId,
  tournamentId: roundSummaries.tournamentId,
  playerId: roundSummaries.playerId,
  date: roundSummaries.date,
  firstName: players.firstName,
  lastName: players.lastName,
  username: players.username,
  image: players.image,
  courseId: roundSummaries.courseId,
  teeId: rounds.teeId,
  courseRating: roundSummaries.courseRating,
  courseSlope: roundSummaries.courseSlope,
  scoreDifferential: roundSummaries.scoreDifferential,
};

function readRoundRows(where: SQL) {
  return db
    .select({
      ...roundRowFields,
      matchId: roundSummaries.matchId,
      playerIndexOverride: roundSummaries.playerIndexOverride,
      playsTournamentSkins: rounds.playsTournamentSkins,
    })
    .from(roundSummaries)
    .innerJoin(rounds, eq(rounds.id, roundSummaries.roundId))
    .innerJoin(players, eq(players.id, roundSummaries.playerId))
    .where(where);
}

function readCourseHoles(courseId: CourseIdQuery) {
  return db
    .select({
      hole: courseHoles.hole,
      par: courseHoles.par,
      strokeIndex: courseHoles.handicap,
    })
    .from(courseHoles)
    .where(inArray(courseHoles.courseId, courseId))
    .orderBy(asc(courseHoles.hole));
}

function readCourseTees(courseId: CourseIdQuery) {
  return db
    .select({
      id: courseTees.id,
      name: courseTees.name,
      color: courseTees.color,
      rating: courseTees.rating,
      slope: courseTees.slope,
      totalYards: sql<number | null>`sum(${teeYardages.yards})::int`.mapWith(
        (value) => (value == null ? null : Number(value)),
      ),
    })
    .from(courseTees)
    .leftJoin(teeYardages, eq(teeYardages.teeId, courseTees.id))
    .where(inArray(courseTees.courseId, courseId))
    .groupBy(
      courseTees.id,
      courseTees.name,
      courseTees.color,
      courseTees.rating,
      courseTees.slope,
      courseTees.sortOrder,
    )
    .orderBy(asc(courseTees.sortOrder), asc(courseTees.id));
}

function readTeeYards(where: SQL) {
  return db
    .selectDistinct({
      teeId: teeYardages.teeId,
      hole: teeYardages.hole,
      yards: teeYardages.yards,
    })
    .from(teeYardages)
    .innerJoin(rounds, eq(rounds.teeId, teeYardages.teeId))
    .where(where)
    .orderBy(asc(teeYardages.teeId), asc(teeYardages.hole));
}

async function readPriorRounds(where: SQL) {
  const current = db
    .select({
      currentRoundId: sql<number>`${rounds.id}`.as("current_round_id"),
      currentPlayerId: sql<string>`${rounds.playerId}`.as("current_player_id"),
      currentClubId: sql<number>`${seasons.clubId}`.as("current_club_id"),
      currentDate: sql<Date>`${rounds.date}`.as("current_date"),
    })
    .from(rounds)
    .innerJoin(tournaments, eq(tournaments.id, rounds.tournamentId))
    .innerJoin(seasons, eq(seasons.id, tournaments.seasonId))
    .where(where)
    .as("current_rounds");

  const ranked = db
    .select({
      forRoundId: current.currentRoundId,
      id: roundSummaries.roundId,
      date: roundSummaries.date,
      courseHandle: courses.handle,
      courseName: courses.name,
      courseRating: roundSummaries.courseRating,
      courseSlope: roundSummaries.courseSlope,
      totalStrokes: roundSummaries.totalStrokes,
      scoreDifferential: roundSummaries.scoreDifferential,
      recency:
        sql<number>`row_number() over (partition by ${current.currentRoundId} order by ${roundSummaries.date} desc, ${roundSummaries.roundId} desc)`.as(
          "recency",
        ),
    })
    .from(current)
    .innerJoin(
      roundSummaries,
      and(
        eq(roundSummaries.playerId, current.currentPlayerId),
        eq(roundSummaries.clubId, current.currentClubId),
        lt(roundSummaries.date, current.currentDate),
      ),
    )
    .innerJoin(courses, eq(courses.id, roundSummaries.courseId))
    .where(
      and(
        isNotNull(roundSummaries.tournamentId),
        eq(roundSummaries.isComplete, true),
        isNotNull(roundSummaries.scoreDifferential),
      ),
    )
    .as("ranked_prior_rounds");

  const rows = await db
    .select({
      forRoundId: ranked.forRoundId,
      prior: {
        id: ranked.id,
        date: ranked.date,
        courseHandle: ranked.courseHandle,
        courseName: ranked.courseName,
        courseRating: ranked.courseRating,
        courseSlope: ranked.courseSlope,
        totalStrokes: ranked.totalStrokes,
        scoreDifferential: ranked.scoreDifferential,
      },
    })
    .from(ranked)
    .where(lte(ranked.recency, PLAYER_INDEX_ROUND_LIMIT))
    .orderBy(asc(ranked.forRoundId), desc(ranked.date), desc(ranked.id));

  return Map.groupBy(
    rows.flatMap(({ forRoundId, prior: { scoreDifferential, ...prior } }) =>
      scoreDifferential == null
        ? []
        : [{ forRoundId, prior: { ...prior, scoreDifferential } }],
    ),
    (row) => row.forRoundId,
  );
}

type PriorRoundsByRoundId = Awaited<ReturnType<typeof readPriorRounds>>;

function scorecardsByRound({
  scores,
  greenies,
}: Awaited<ReturnType<typeof readScorecardsByRounds>>) {
  const scoresByRoundId = Map.groupBy(scores, (row) => row.roundId);
  const greeniesByRoundId = Map.groupBy(greenies, (row) => row.roundId);
  return (roundId: number) => ({
    scores: scoresByRoundId.get(roundId) ?? [],
    greenies: greeniesByRoundId.get(roundId) ?? [],
  });
}

type Scorecard = ReturnType<ReturnType<typeof scorecardsByRound>>;

function scoreDisplayRound<
  Row extends { courseSlope: number },
  Source extends HandicapSource,
>(row: Row, scorecard: Scorecard, source: Source) {
  const score = scoreRound({
    scores: scorecard.scores,
    slope: row.courseSlope,
    source,
  });
  return {
    round: { ...row, ...scorecard, ...scoreSummary(score) },
    score,
  };
}

function buildTournamentRound<Row extends { id: number; courseSlope: number }>(
  row: Row,
  tournamentId: number,
  scorecard: Scorecard,
  priorByRoundId: PriorRoundsByRoundId,
) {
  const priorRounds = (priorByRoundId.get(row.id) ?? []).map(
    ({ prior }) => prior,
  );
  const { round, score } = scoreDisplayRound(
    { ...row, tournamentId },
    scorecard,
    { kind: "tournament", priorRounds },
  );
  const used = new Set(score.usedPriorRoundIds);
  const handicapDetails: HandicapDetails = {
    priorRounds: priorRounds.map((prior) => ({
      ...prior,
      usedForPlayerIndex: used.has(prior.id),
    })),
    playerIndex: score.playerIndex,
    courseHandicap: score.courseHandicap,
  };
  return { round, playerIndex: score.playerIndex, handicapDetails };
}

async function readRounds({ by, id }: Scope) {
  const where = scopes[by].roundsIn(id);
  const courseId = scopes[by].courseOf(id);
  const [rows, scorecards, holes, tees, teeYards, priorByRoundId] =
    await Promise.all([
      readRoundRows(where),
      readScorecardsByRounds(where),
      readCourseHoles(courseId),
      readCourseTees(courseId),
      readTeeYards(where),
      readPriorRounds(where),
    ]);

  const scorecardOf = scorecardsByRound(scorecards);
  const yardsByTeeId = Map.groupBy(teeYards, (row) => row.teeId);

  const handicapDetails = new Map<number, HandicapDetails>();
  const assessed = rows.map((row): DisplayRound => {
    const {
      tournamentId,
      matchId,
      playerIndexOverride,
      playsTournamentSkins,
      ...fields
    } = row;
    const scorecard = scorecardOf(row.id);
    const yards = (yardsByTeeId.get(row.teeId) ?? []).map(
      ({ hole, yards }) => ({ hole, yards }),
    );

    if (tournamentId != null) {
      const tournamentRound = buildTournamentRound(
        fields,
        tournamentId,
        scorecard,
        priorByRoundId,
      );
      handicapDetails.set(row.id, tournamentRound.handicapDetails);
      return {
        ...tournamentRound.round,
        kind: "tournament",
        playsTournamentSkins,
        yards,
      };
    }

    if (matchId != null) {
      const override =
        playerIndexOverride == null ? null : Number(playerIndexOverride);
      const { round } = scoreDisplayRound(fields, scorecard, {
        kind: "match",
        playerIndexOverride: override,
      });
      return {
        ...round,
        kind: "match",
        matchId,
        playerIndexOverride: override,
        yards,
      };
    }

    const { round } = scoreDisplayRound(fields, scorecard, { kind: "casual" });
    return { ...round, kind: "casual", yards };
  });

  return {
    course: { holes, tees },
    rounds: assessed.sort(compareRoundsByScore),
    handicapDetails,
  };
}

function ofKind<K extends DisplayRound["kind"]>(kind: K) {
  return (round: DisplayRound): round is Extract<DisplayRound, { kind: K }> =>
    round.kind === kind;
}

export const getTournamentRounds = cache(
  async (tournamentId: number): Promise<RoundsRead<TournamentRound>> => {
    const { course, rounds } = await readRounds({
      by: "tournament",
      id: tournamentId,
    });
    return { course, rounds: rounds.filter(ofKind("tournament")) };
  },
);

export const getMatchRounds = cache(
  async (matchId: number): Promise<RoundsRead<MatchRound>> => {
    const { course, rounds } = await readRounds({ by: "match", id: matchId });
    return { course, rounds: rounds.filter(ofKind("match")) };
  },
);

export type SeasonRound = Omit<
  TournamentRound,
  "kind" | "yards" | "playsTournamentSkins"
> & {
  courseHandle: string;
  courseName: string;
  playerIndex: number | null;
};

export const getSeasonRounds = cache(
  async (clubId: number, season: number): Promise<SeasonRound[]> => {
    const where = inArray(
      rounds.tournamentId,
      db
        .select({ id: tournaments.id })
        .from(tournaments)
        .innerJoin(seasons, eq(seasons.id, tournaments.seasonId))
        .where(and(eq(seasons.clubId, clubId), eq(seasons.number, season))),
    );
    const [rows, scorecards, priorByRoundId] = await Promise.all([
      db
        .select({
          ...roundRowFields,
          courseHandle: courses.handle,
          courseName: courses.name,
        })
        .from(roundSummaries)
        .innerJoin(rounds, eq(rounds.id, roundSummaries.roundId))
        .innerJoin(players, eq(players.id, roundSummaries.playerId))
        .innerJoin(courses, eq(courses.id, roundSummaries.courseId))
        .where(where),
      readScorecardsByRounds(where),
      readPriorRounds(where),
    ]);

    const scorecardOf = scorecardsByRound(scorecards);

    return rows.flatMap(({ tournamentId, ...fields }) => {
      if (tournamentId == null) return [];
      const { round, playerIndex } = buildTournamentRound(
        fields,
        tournamentId,
        scorecardOf(fields.id),
        priorByRoundId,
      );
      return [{ ...round, playerIndex }];
    });
  },
);

function readRoundDetails(roundId: number) {
  return db
    .select({
      clubId: seasons.clubId,
      clubName: clubs.name,
      tournamentSeason: seasons.number,
      courseHandle: courses.handle,
      courseName: courses.name,
      courseImgUrl: courses.imgUrl,
    })
    .from(rounds)
    .innerJoin(courses, eq(rounds.courseId, courses.id))
    .leftJoin(tournaments, eq(rounds.tournamentId, tournaments.id))
    .leftJoin(seasons, eq(tournaments.seasonId, seasons.id))
    .leftJoin(clubs, eq(seasons.clubId, clubs.id))
    .where(eq(rounds.id, roundId))
    .limit(1);
}

export const getRoundById = cache(
  async (roundId: number, withHandicapDetails = false) => {
    const [[details], read] = await Promise.all([
      readRoundDetails(roundId),
      readRounds({ by: "round", id: roundId }),
    ]);
    const [round] = read.rounds;
    if (!details || !round) return undefined;

    return {
      ...round,
      ...details,
      course: read.course,
      handicapDetails: withHandicapDetails
        ? (read.handicapDetails.get(roundId) ?? null)
        : null,
    };
  },
);
