import type { NetScoringRound } from "@/modules/rounds/server";
import { displayName, getInitials } from "@/modules/players";
import { required } from "@/lib/required";
import type { MatchSkinsResult } from "./scoring";

export type SkinPlayerView = ReturnType<typeof toSkinsView>["players"][number];

export function toSkinsView(
  result: Extract<MatchSkinsResult, { status: "ready" }>,
  rounds: NetScoringRound[],
) {
  const roundsById = new Map(rounds.map((round) => [round.id, round]));
  return {
    holes: result.holes,
    players: result.players.map((player) => {
      const round = required(roundsById.get(player.id), `Round ${player.id}`);
      return {
        ...player,
        name: displayName(round),
        initials: getInitials(round),
        image: round.image,
      };
    }),
  };
}
