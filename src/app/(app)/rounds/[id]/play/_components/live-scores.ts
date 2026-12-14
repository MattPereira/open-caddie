import type { MatchFormat } from "@/app/(app)/matches/schema";
import type {
  CourseHole,
  DisplayRound,
  RoundHoleScore,
} from "@/modules/rounds/server";
import { scoreRound, scoreSummary } from "@/modules/rounds";
import { HOLE_NUMBERS } from "@/modules/courses";
import type { PlayRounds } from "./play-rounds";

export type ScoreEntry = {
  hole: number;
  par: number | null;
  yards: number | null;
  strokes: number | null;
  putts: number | null;
};

export type ScoresByRoundId = Record<number, ScoreEntry[]>;

export type LiveRound = Pick<
  DisplayRound,
  | "id"
  | "playingHandicap"
  | "totalStrokes"
  | "totalPutts"
  | "recordedStrokesCount"
  | "recordedPuttsCount"
  | "netStrokes"
> & {
  scores: RoundHoleScore[];
};

export type MatchScoreboard<R extends LiveRound> = {
  format: MatchFormat;
  rounds: R[];
  teams: { id: number; name: string; rounds: R[] }[];
};

type ScoredRound = Pick<LiveRound, "id" | "scores"> &
  Pick<DisplayRound, "yards">;

export function buildScoreBase(
  { round, scorableRounds }: PlayRounds<ScoredRound>,
  holes: Pick<CourseHole, "hole" | "par">[],
): ScoresByRoundId {
  const base: ScoresByRoundId = {};
  for (const scored of [round, ...scorableRounds]) {
    base[scored.id] = toScoreEntries(scored, holes);
  }
  return base;
}

export function projectLiveRounds<
  R extends LiveRound,
  L extends LiveRound = R,
>({
  round,
  leaderboardRounds,
  matchScoreboard,
  scoresByRoundId,
}: {
  round: R;
  leaderboardRounds: L[] | undefined;
  matchScoreboard: MatchScoreboard<R> | null;
  scoresByRoundId: ScoresByRoundId;
}) {
  const project = <T extends LiveRound>(target: T) => {
    const scores = scoresByRoundId[target.id];
    return scores ? projectLiveRound(target, scores) : target;
  };

  return {
    round: project(round),
    leaderboardRounds: leaderboardRounds?.map(project),
    matchScoreboard:
      matchScoreboard && projectMatchScoreboard(matchScoreboard, project),
  };
}

function toScoreEntries(
  round: ScoredRound,
  holes: Pick<CourseHole, "hole" | "par">[],
): ScoreEntry[] {
  const scoreByHole = new Map(round.scores.map((s) => [s.hole, s]));
  const parByHole = new Map(holes.map((h) => [h.hole, h.par]));
  const yardsByHole = new Map(round.yards.map((y) => [y.hole, y.yards]));
  return HOLE_NUMBERS.map((hole) => {
    const existing = scoreByHole.get(hole);
    return {
      hole,
      par: existing?.par ?? parByHole.get(hole) ?? null,
      yards: yardsByHole.get(hole) ?? null,
      strokes: existing?.strokes ?? null,
      putts: existing?.putts ?? null,
    };
  });
}

function projectLiveRound<R extends LiveRound>(
  round: R,
  scores: ScoreEntry[],
): R {
  return {
    ...round,
    ...scoreSummary(
      scoreRound({ scores, playingHandicap: round.playingHandicap }),
    ),
    scores: scores.map(({ hole, par, strokes, putts }) => ({
      hole,
      par,
      strokes,
      putts,
    })),
  };
}

function projectMatchScoreboard<R extends LiveRound>(
  scoreboard: MatchScoreboard<R>,
  project: (round: R) => R,
): MatchScoreboard<R> {
  const rounds = scoreboard.rounds.map(project);
  const roundsById = new Map(rounds.map((r) => [r.id, r]));
  return {
    ...scoreboard,
    rounds,
    teams: scoreboard.teams.map((team) => ({
      ...team,
      rounds: team.rounds.map((r) => roundsById.get(r.id) ?? project(r)),
    })),
  };
}
