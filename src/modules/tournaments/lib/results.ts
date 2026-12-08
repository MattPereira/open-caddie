import { comparePlayers, type SortablePlayer } from "@/modules/players";
import { compareNullableNumbers, compareRoundsByScore } from "@/modules/rounds";
import { HOLE_COUNT, HOLE_NUMBERS } from "@/modules/courses";

type ResultsPlayer = SortablePlayer;

export type StrokesRankingRound = ResultsPlayer & {
  isComplete: boolean;
  netStrokes: number | null;
  totalStrokes: number;
};

export type PuttsRankingRound = StrokesRankingRound & {
  totalPutts: number;
  /** From scoreRound: putts recorded on all 18 holes. */
  hasAllPutts: boolean;
};

export type GreenieResult = ResultsPlayer & {
  hole: number;
  feet: number;
  inches: number;
};

export type TournamentSkinsRound = ResultsPlayer & {
  isComplete: boolean;
  playingHandicap: number;
  scores: readonly {
    hole: number;
    strokeIndex: number | null;
    strokes: number | null;
  }[];
};

export type TournamentSkin<T extends TournamentSkinsRound> = {
  hole: number;
  round: T;
  strokes: number;
  netStrokes: number;
};

export function tournamentRankingByStrokes<T extends StrokesRankingRound>(
  rounds: readonly T[],
) {
  return rounds
    .filter((round) => round.isComplete && round.netStrokes != null)
    .sort(compareRoundsByScore);
}

export function tournamentRankingByPutts<T extends PuttsRankingRound>(
  rounds: readonly T[],
) {
  return rounds
    .filter((round) => round.isComplete && round.hasAllPutts)
    .sort(
      (a, b) =>
        a.totalPutts - b.totalPutts ||
        compareNullableNumbers(a.netStrokes, b.netStrokes) ||
        a.totalStrokes - b.totalStrokes ||
        comparePlayers(a, b),
    );
}

export function greenieWinners<T extends GreenieResult>(
  greenies: readonly T[],
) {
  const winnersByHole = new Map<number, T>();

  for (const greenie of [...greenies].sort(compareGreenies)) {
    if (!winnersByHole.has(greenie.hole)) {
      winnersByHole.set(greenie.hole, greenie);
    }
  }

  return Array.from(winnersByHole.values());
}

export type TournamentSkinsHoleResult = "won" | "tied" | "skipped";

export type TournamentSkinsCell = {
  hole: number;
  /** Null when the hole has no score or no Stroke Index to net it with. */
  netStrokes: number | null;
  receivedStroke: boolean;
  wonSkin: boolean;
};

export type TournamentSkinsRow<T extends TournamentSkinsRound> = {
  round: T;
  skinsWon: number;
  cells: TournamentSkinsCell[];
};

export type TournamentSkinsTable<T extends TournamentSkinsRound> = {
  holes: { hole: number; result: TournamentSkinsHoleResult }[];
  /** Complete Rounds by skins won then name, then incomplete Rounds by name. */
  rows: TournamentSkinsRow<T>[];
};

export function tournamentSkins<T extends TournamentSkinsRound>(
  rounds: readonly T[],
): TournamentSkin<T>[] {
  const completeRounds = rounds.filter((round) => round.isComplete);

  return HOLE_NUMBERS.flatMap((hole) => {
    const { winner } = scoreSkinsHole(completeRounds, hole);
    return winner ? [winner] : [];
  });
}

export function tournamentSkinsTable<T extends TournamentSkinsRound>(
  rounds: readonly T[],
): TournamentSkinsTable<T> {
  const completeRounds = rounds.filter((round) => round.isComplete);
  const scoredHoles = HOLE_NUMBERS.map((hole) => ({
    hole,
    ...scoreSkinsHole(completeRounds, hole),
  }));

  const rows = rounds.map((round) => {
    const cells = scoredHoles.map(({ hole, winner }) => {
      const score = netHoleScore(round, hole);
      return {
        hole,
        netStrokes: score?.netStrokes ?? null,
        receivedStroke: score?.receivedStroke ?? false,
        wonSkin: winner?.round === round,
      };
    });

    return {
      round,
      skinsWon: cells.filter((cell) => cell.wonSkin).length,
      cells,
    };
  });

  return {
    holes: scoredHoles.map(({ hole, result }) => ({ hole, result })),
    rows: rows.sort(
      (a, b) =>
        Number(b.round.isComplete) - Number(a.round.isComplete) ||
        b.skinsWon - a.skinsWon ||
        comparePlayers(a.round, b.round),
    ),
  };
}

// Unlike Match Skins, tied holes are dead: nothing carries forward.
function scoreSkinsHole<T extends TournamentSkinsRound>(
  completeRounds: readonly T[],
  hole: number,
): { result: TournamentSkinsHoleResult; winner?: TournamentSkin<T> } {
  const holeScores = completeRounds.flatMap((round) => {
    const score = netHoleScore(round, hole);
    return score ? [{ hole, round, ...score }] : [];
  });

  if (holeScores.length === 0 || holeScores.length !== completeRounds.length) {
    return { result: "skipped" };
  }

  const lowest = Math.min(...holeScores.map((score) => score.netStrokes));
  const lowScores = holeScores.filter((score) => score.netStrokes === lowest);

  if (lowScores.length !== 1) return { result: "tied" };

  const { round, strokes, netStrokes } = lowScores[0];
  return { result: "won", winner: { hole, round, strokes, netStrokes } };
}

function netHoleScore(round: TournamentSkinsRound, hole: number) {
  const score = round.scores.find((s) => s.hole === hole);
  if (score?.strokes == null || score.strokeIndex == null) return null;

  const receivedStroke =
    score.strokeIndex <= strokedHoleCount(round.playingHandicap);

  return {
    strokes: score.strokes,
    netStrokes: receivedStroke ? score.strokes - 1 : score.strokes,
    receivedStroke,
  };
}

function strokedHoleCount(playingHandicap: number) {
  return Math.min(HOLE_COUNT, Math.max(0, Math.floor(playingHandicap / 2)));
}

function compareGreenies(a: GreenieResult, b: GreenieResult) {
  return (
    a.hole - b.hole ||
    a.feet * 12 + a.inches - (b.feet * 12 + b.inches) ||
    comparePlayers(a, b)
  );
}
