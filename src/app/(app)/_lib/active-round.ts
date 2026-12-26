import { toIsoDate } from "@/lib/dates";
import { getActiveRoundForPlayer, getRoundById } from "@/modules/rounds/server";
import type { EventRef } from "./home-selection";

export type ActiveRound = NonNullable<
  Awaited<ReturnType<typeof getHomeActiveRound>>
>;

export async function getHomeActiveRound(playerId: string, today: Date) {
  const active = await getActiveRoundForPlayer(playerId, today);
  const round = active && (await getRoundById(active.roundId));
  if (!round) return null;

  const scoredHoles = new Set(
    round.scores
      .filter((score) => score.strokes != null)
      .map((score) => score.hole),
  );
  const event: EventRef =
    round.kind === "tournament"
      ? { kind: "tournament", id: round.tournamentId }
      : { kind: "match", id: round.matchId };

  return {
    event,
    href: event
      ? `/${event.kind === "tournament" ? "tournaments" : "matches"}/${event.id}`
      : `/rounds/${active.roundId}`,
    playHref: `/rounds/${active.roundId}/play`,
    date: toIsoDate(active.date),
    courseName: active.courseName,
    courseImgUrl: active.courseImgUrl,
    round,
    nextHole:
      round.course.holes.find(({ hole }) => !scoredHoles.has(hole))?.hole ??
      null,
  };
}
