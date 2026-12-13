import { HOLE_COUNT } from "@/modules/courses";

const standardSlopeRating = 113;

export const PLAYER_INDEX_ROUND_LIMIT = 4;
const playerIndexDifferentialsUsed = 2;

type PriorHandicapRound = {
  id: number;
  date: Date;
  scoreDifferential: number;
};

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
  | { playingHandicap: number | null };

export type ScoreRoundInput = { scores: readonly HoleScore[] } & HandicapInput;

export type RoundScore = {
  totalStrokes: number;
  totalPutts: number;
  recordedStrokesCount: number;
  recordedPuttsCount: number;
  isComplete: boolean;
  hasAllPutts: boolean;
  playerIndex: number | null;
  courseHandicap: number | null;
  playingHandicap: number | null;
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
    playerIndex = source.playerIndexOverride ?? 0;
    usedPriorRoundIds = [];
  } else {
    const used = selectPlayerIndexRounds(source.priorRounds);
    playerIndex = averageDifferential(used);
    usedPriorRoundIds = used.map((round) => round.id);
  }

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
