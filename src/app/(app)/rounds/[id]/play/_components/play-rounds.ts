import type { RoundEvent } from "@/modules/rounds/server";

export function eventPage(round: RoundEvent) {
  if (round.kind === "tournament") {
    return { href: `/tournaments/${round.tournamentId}`, label: "Tournament" };
  }
  if (round.kind === "match") {
    return { href: `/matches/${round.matchId}`, label: "Match" };
  }
  return null;
}

export type PlayRounds<R> = { round: R; scorableRounds: R[] };

export function pickPlayRounds<R extends { id: number }>(
  eventRounds: readonly R[],
  roundId: number,
  scorableRoundIds: readonly number[],
): PlayRounds<R> | null {
  const byId = new Map(eventRounds.map((round) => [round.id, round]));
  const round = byId.get(roundId);
  if (!round) return null;
  return {
    round,
    scorableRounds: scorableRoundIds.flatMap((id) => byId.get(id) ?? []),
  };
}
