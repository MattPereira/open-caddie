import { HOLE_COUNT } from "@/modules/courses";
import { comparePlayers, type SortablePlayer } from "@/modules/players";

const ROUNDING = 1e6;

type LeaderboardRound = SortablePlayer & {
  playingHandicap: number;
  totalStrokes: number;
  scores: readonly {
    par: number | null;
    strokeIndex: number | null;
    strokes: number | null;
  }[];
};

export type LeaderboardEntry<T extends LeaderboardRound> = {
  round: T;
  thru: number;
  netToPar: number;
  position: number;
  tied: boolean;
};

export function tournamentLeaderboard<T extends LeaderboardRound>(
  rounds: readonly T[],
): LeaderboardEntry<T>[] {
  return rounds
    .map((round) => ({ round, ...scoreToPar(round) }))
    .filter(({ thru }) => thru > 0)
    .sort(
      (a, b) =>
        a.netToPar - b.netToPar ||
        b.thru - a.thru ||
        a.round.totalStrokes - b.round.totalStrokes ||
        comparePlayers(a.round, b.round),
    )
    .map((entry, _, entries) => {
      const tiedWith = entries.filter(
        ({ netToPar }) => netToPar === entry.netToPar,
      );
      return {
        ...entry,
        position: entries.indexOf(tiedWith[0]) + 1,
        tied: tiedWith.length > 1,
      };
    });
}

export function formatNetToPar(netToPar: number) {
  const size = Math.abs(netToPar).toFixed(1);
  if (size === "0.0") return "E";
  return netToPar > 0 ? `+${size}` : `−${size}`;
}

function scoreToPar({ playingHandicap, scores }: LeaderboardRound) {
  const holes = scores.flatMap(({ par, strokeIndex, strokes }) =>
    par == null || strokeIndex == null || strokes == null
      ? []
      : [strokes - strokesReceived(playingHandicap, strokeIndex) - par],
  );
  const total = holes.reduce((sum, hole) => sum + hole, 0);
  return {
    thru: holes.length,
    netToPar: Math.round(total * ROUNDING) / ROUNDING,
  };
}

function strokesReceived(playingHandicap: number, strokeIndex: number) {
  const everyHole = Math.floor(playingHandicap / HOLE_COUNT);
  const leftOver = playingHandicap - everyHole * HOLE_COUNT;
  return everyHole + Math.min(1, Math.max(0, leftOver - (strokeIndex - 1)));
}
