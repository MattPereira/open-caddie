type PlayerRound = { playerId: string };

export function findPlayerRound<Round extends PlayerRound>(
  rounds: readonly Round[],
  playerId: string | null | undefined,
): Round | null {
  return rounds.find((round) => round.playerId === playerId) ?? null;
}
