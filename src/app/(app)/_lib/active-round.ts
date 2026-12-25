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

  const strokesByHole = new Map(
    round.scores.map((score) => [score.hole, score.strokes]),
  );
  const holes = round.course.holes.map((hole) => ({
    ...hole,
    strokes: strokesByHole.get(hole.hole) ?? null,
  }));
  const parPlayed = holes
    .filter((hole) => hole.strokes != null)
    .reduce((total, hole) => total + hole.par, 0);
  const event: EventRef | null =
    round.kind === "tournament"
      ? { kind: "tournament", id: round.tournamentId }
      : round.kind === "match"
        ? { kind: "match", id: round.matchId }
        : null;

  return {
    event,
    href: event
      ? `/${event.kind === "tournament" ? "tournaments" : "matches"}/${event.id}`
      : `/rounds/${active.roundId}`,
    playHref: `/rounds/${active.roundId}/play`,
    date: toIsoDate(active.date),
    courseName: active.courseName,
    courseImgUrl: active.courseImgUrl,
    strokes: round.totalStrokes,
    toPar: round.totalStrokes - parPlayed,
    thru: round.recordedStrokesCount,
    holes,
    nextHole: holes.find((hole) => hole.strokes == null)?.hole ?? null,
  };
}
