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

// Unlike Match Skins, tied holes are dead: nothing carries forward.
export function tournamentSkins<T extends TournamentSkinsRound>(
  rounds: readonly T[],
): TournamentSkin<T>[] {
  const completeRounds = rounds.filter((round) => round.isComplete);
  const skins: TournamentSkin<T>[] = [];

  for (const hole of HOLE_NUMBERS) {
    const holeScores = completeRounds.flatMap((round) => {
      const score = round.scores.find((s) => s.hole === hole);
      if (score?.strokes == null || score.strokeIndex == null) return [];

      return [
        {
          hole,
          round,
          strokes: score.strokes,
          netStrokes:
            score.strokeIndex <= strokedHoleCount(round.playingHandicap)
              ? score.strokes - 1
              : score.strokes,
        },
      ];
    });

    if (
      holeScores.length === 0 ||
      holeScores.length !== completeRounds.length
    ) {
      continue;
    }

    const lowest = Math.min(...holeScores.map((score) => score.netStrokes));
    const lowScores = holeScores.filter((score) => score.netStrokes === lowest);

    if (lowScores.length === 1) skins.push(lowScores[0]);
  }

  return skins;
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
