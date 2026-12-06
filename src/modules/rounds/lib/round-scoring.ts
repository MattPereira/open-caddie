// Pure so client components can import it. The round_summaries view
// (db/schema.ts) computes the same totals, counts, is_complete and
// has_all_putts in SQL; db/round-summaries.integration.test.ts fails if they disagree.

import { HOLE_COUNT } from "@/modules/courses";

const standardSlopeRating = 113;

/**
 * How many of the most recent prior Rounds are eligible for a Player Index.
 * Exported so queries can cap their fetch; scoreRound still windows whatever
 * it receives.
 */
export const PLAYER_INDEX_ROUND_LIMIT = 4;
const playerIndexDifferentialsUsed = 2;

export type PriorHandicapRound = {
  id: number;
  date: Date;
  scoreDifferential: number;
};

/**
 * A Round's handicap inputs, by its event. The event decides the Playing
 * Handicap: a Tournament Round's is computed from prior Rounds, a Match
 * Round's comes from its Player Index Override, and a casual Round has none.
 */
export type HandicapSource =
  | { kind: "tournament"; priorRounds: PriorHandicapRound[] }
  | { kind: "match"; playerIndexOverride: number | null }
  | { kind: "casual" };

export type HoleScore = {
  hole: number;
  strokes: number | null;
  putts: number | null;
};

type HandicapInput =
  | { slope: number; source: HandicapSource }
  // A Round the server already assessed, rescored with new hole scores (the
  // live play screen): its Playing Handicap doesn't depend on its scores.
  | { playingHandicap: number | null };

export type ScoreRoundInput = { scores: readonly HoleScore[] } & HandicapInput;

export type RoundScore = {
  totalStrokes: number;
  totalPutts: number;
  recordedStrokesCount: number;
  recordedPuttsCount: number;
  /** Complete Round: strokes on all 18 holes. */
  isComplete: boolean;
  /** Putts on all 18 holes. Independent of isComplete. */
  hasAllPutts: boolean;
  playerIndex: number | null;
  courseHandicap: number | null;
  playingHandicap: number | null;
  /** Null until the Round is complete, and without a Playing Handicap. */
  netStrokes: number | null;
  usedPriorRoundIds: number[];
};

type ScoreSummaryField =
  | "totalStrokes"
  | "totalPutts"
  | "recordedStrokesCount"
  | "recordedPuttsCount"
  | "isComplete"
  | "hasAllPutts"
  | "playingHandicap"
  | "netStrokes";

/**
 * The parts of a RoundScore a display Round carries, and live play rescores:
 * everything but the handicap's workings.
 */
export type ScoreSummary<S extends RoundScore = RoundScore> = Pick<
  S,
  ScoreSummaryField
>;

export function scoreSummary<S extends RoundScore>(score: S): ScoreSummary<S> {
  return {
    totalStrokes: score.totalStrokes,
    totalPutts: score.totalPutts,
    recordedStrokesCount: score.recordedStrokesCount,
    recordedPuttsCount: score.recordedPuttsCount,
    isComplete: score.isComplete,
    hasAllPutts: score.hasAllPutts,
    playingHandicap: score.playingHandicap,
    netStrokes: score.netStrokes,
  };
}

type EventRoundScore = RoundScore & {
  courseHandicap: number;
  playingHandicap: number;
};

type MatchRoundScore = EventRoundScore & { playerIndex: number };

type CasualRoundScore = RoundScore & {
  playingHandicap: null;
  netStrokes: null;
};

// A conditional rather than overloads so a caller generic over its source
// still gets the narrowed score once the source is known.
type ScoreFor<I extends ScoreRoundInput> = I extends {
  source: { kind: "match" };
}
  ? MatchRoundScore
  : I extends { source: { kind: "tournament" } }
    ? EventRoundScore
    : I extends { source: { kind: "casual" } }
      ? CasualRoundScore
      : RoundScore;

type Handicap = Pick<
  RoundScore,
  "playerIndex" | "courseHandicap" | "playingHandicap" | "usedPriorRoundIds"
>;

/**
 * Everything the app shows about a Round's score, from its hole scores and
 * handicap inputs. Pure: callers gather the inputs. Resolve a Player Index ->
 * scale it by the Tee's slope to a Course Handicap -> apply it as the Playing
 * Handicap -> subtract from a Complete Round's strokes for net.
 */
export function scoreRound<I extends ScoreRoundInput>(input: I): ScoreFor<I>;
export function scoreRound(input: ScoreRoundInput): RoundScore {
  const totals = sumScores(input.scores);
  const isComplete = totals.recordedStrokesCount === HOLE_COUNT;
  const handicap =
    "source" in input
      ? assessHandicap(input.source, input.slope)
      : {
          playerIndex: null,
          courseHandicap: null,
          playingHandicap: input.playingHandicap,
          usedPriorRoundIds: [],
        };

  return {
    ...totals,
    isComplete,
    hasAllPutts: totals.recordedPuttsCount === HOLE_COUNT,
    ...handicap,
    netStrokes:
      isComplete && handicap.playingHandicap != null
        ? totals.totalStrokes - handicap.playingHandicap
        : null,
  };
}

function sumScores(scores: readonly HoleScore[]) {
  let totalStrokes = 0;
  let totalPutts = 0;
  let recordedStrokesCount = 0;
  let recordedPuttsCount = 0;
  for (const { strokes, putts } of scores) {
    if (strokes != null) {
      totalStrokes += strokes;
      recordedStrokesCount += 1;
    }
    if (putts != null) {
      totalPutts += putts;
      recordedPuttsCount += 1;
    }
  }
  return { totalStrokes, totalPutts, recordedStrokesCount, recordedPuttsCount };
}

function assessHandicap(source: HandicapSource, slope: number): Handicap {
  if (source.kind === "casual") {
    return {
      playerIndex: null,
      courseHandicap: null,
      playingHandicap: null,
      usedPriorRoundIds: [],
    };
  }

  let playerIndex: number | null;
  let usedPriorRoundIds: number[];

  if (source.kind === "match") {
    // No override means the Match Round plays scratch.
    playerIndex = source.playerIndexOverride ?? 0;
    usedPriorRoundIds = [];
  } else {
    const used = selectPlayerIndexRounds(source.priorRounds);
    playerIndex = averageDifferential(used);
    usedPriorRoundIds = used.map((round) => round.id);
  }

  // A null Player Index (too few prior Rounds) scales to scratch.
  const courseHandicap = ((playerIndex ?? 0) * slope) / standardSlopeRating;

  return {
    playerIndex,
    courseHandicap,
    playingHandicap: courseHandicap,
    usedPriorRoundIds,
  };
}

function compareMostRecent(a: PriorHandicapRound, b: PriorHandicapRound) {
  const dateCompare = b.date.getTime() - a.date.getTime();
  if (dateCompare !== 0) return dateCompare;
  return b.id - a.id;
}

/**
 * Select the prior Rounds feeding the Player Index: the best 2 of the last 4.
 * Empty when there are too few to compute one.
 */
function selectPlayerIndexRounds(
  priorRounds: PriorHandicapRound[],
): PriorHandicapRound[] {
  const selected = [...priorRounds]
    .sort(compareMostRecent)
    .slice(0, PLAYER_INDEX_ROUND_LIMIT)
    .sort((a, b) => a.scoreDifferential - b.scoreDifferential)
    .slice(0, playerIndexDifferentialsUsed);

  return selected.length < playerIndexDifferentialsUsed ? [] : selected;
}

function averageDifferential(rounds: PriorHandicapRound[]): number | null {
  if (rounds.length === 0) return null;
  return (
    rounds.reduce((total, round) => total + round.scoreDifferential, 0) /
    rounds.length
  );
}
