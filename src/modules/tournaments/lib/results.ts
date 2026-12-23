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
  hasAllPutts: boolean;
};

export type GreenieResult = ResultsPlayer & {
  hole: number;
  feet: number;
  inches: number;
};

export type TournamentSkinsRound = ResultsPlayer & {
  isComplete: boolean;
  playsTournamentSkins: boolean;
  playingHandicap: number;
  scores: readonly {
    hole: number;
    strokeIndex: number | null;
    strokes: number | null;
  }[];
};

type TournamentSkin<T extends TournamentSkinsRound> = {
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
  netStrokes: number | null;
  receivedStroke: boolean;
  wonSkin: boolean;
};

export type TournamentSkinsGroup = "counted" | "incomplete" | "notPlaying";

export type TournamentSkinsRow<T extends TournamentSkinsRound> = {
  round: T;
  group: TournamentSkinsGroup;
  skinsWon: number;
  cells: TournamentSkinsCell[];
};

export type TournamentSkinsTable<T extends TournamentSkinsRound> = {
  holes: { hole: number; result: TournamentSkinsHoleResult }[];
  rows: TournamentSkinsRow<T>[];
};

export function tournamentSkinsTable<T extends TournamentSkinsRound>(
  rounds: readonly T[],
): TournamentSkinsTable<T> {
  const countedRounds = rounds.filter(
    (round) => skinsGroup(round) === "counted",
  );
  const scoredHoles = HOLE_NUMBERS.map((hole) => ({
    hole,
    ...scoreSkinsHole(countedRounds, hole),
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
      group: skinsGroup(round),
      skinsWon: cells.filter((cell) => cell.wonSkin).length,
      cells,
    };
  });

  return {
    holes: scoredHoles.map(({ hole, result }) => ({ hole, result })),
    rows: rows.sort(
      (a, b) =>
        SKINS_GROUP_RANK[a.group] - SKINS_GROUP_RANK[b.group] ||
        b.skinsWon - a.skinsWon ||
        comparePlayers(a.round, b.round),
    ),
  };
}

export function hasCountedSkinsRound(rounds: readonly TournamentSkinsRound[]) {
  return rounds.some((round) => skinsGroup(round) === "counted");
}

const SKINS_GROUP_RANK: Record<TournamentSkinsGroup, number> = {
  counted: 0,
  incomplete: 1,
  notPlaying: 2,
};

function skinsGroup(round: TournamentSkinsRound): TournamentSkinsGroup {
  if (!round.playsTournamentSkins) return "notPlaying";
  return round.isComplete ? "counted" : "incomplete";
}

function scoreSkinsHole<T extends TournamentSkinsRound>(
  countedRounds: readonly T[],
  hole: number,
): { result: TournamentSkinsHoleResult; winner?: TournamentSkin<T> } {
  const holeScores = countedRounds.flatMap((round) => {
    const score = netHoleScore(round, hole);
    return score ? [{ hole, round, ...score }] : [];
  });

  if (holeScores.length === 0 || holeScores.length !== countedRounds.length) {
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
