import { getActiveRoundForPlayer, getRoundById } from "@/modules/rounds/server";
import type { EventRef } from "./home-selection";

export type ActiveRound = NonNullable<
  Awaited<ReturnType<typeof getHomeActiveRound>>
>;

export async function getHomeActiveRound(playerId: string, today: Date) {
  const active = await getActiveRoundForPlayer(playerId, today);
  const round = active && (await getRoundById(active.roundId));
  if (!round) return null;

  const event: EventRef =
    round.kind === "tournament"
      ? { kind: "tournament", id: round.tournamentId }
      : { kind: "match", id: round.matchId };

  return {
    event,
    playHref: `/rounds/${active.roundId}/play`,
    round,
  };
}
