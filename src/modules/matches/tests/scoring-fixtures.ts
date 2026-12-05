import type { ScoringRound } from "@/modules/matches";

export const holes = Array.from({ length: 18 }, (_, index) => ({
  hole: index + 1,
  strokeIndex: index + 1,
}));

export function round(
  id: number,
  playingHandicap: number | null,
  strokesByHole: Partial<Record<number, number | null>> = {},
): ScoringRound {
  const scores = holes.map(({ hole }) => ({
    hole,
    strokes: strokesByHole[hole] ?? null,
  }));
  return {
    id,
    playerId: `player-${id}`,
    kind: "match",
    playingHandicap,
    recordedStrokesCount: scores.filter((score) => score.strokes != null)
      .length,
    scores,
  };
}
