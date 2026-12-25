const LIST_LIMIT = 3;

type DatedEvent = { id: number; date: string };

export type EventRef = { kind: "tournament" | "match"; id: number };

type SelectionInput = {
  tournaments: (DatedEvent & { clubId: number })[];
  matches: (DatedEvent & { createdByPlayerId: string })[];
  played: { tournamentId: number | null; matchId: number | null }[];
  clubIds: number[];
  playerId: string;
  today: string;
  activeEvent: EventRef | null;
};

export function selectHomeEvents({
  tournaments,
  matches,
  played,
  clubIds,
  playerId,
  today,
  activeEvent,
}: SelectionInput) {
  const playedTournaments = new Set(played.map((round) => round.tournamentId));
  const playedMatches = new Set(played.map((round) => round.matchId));

  const mine = [
    ...tournaments
      .filter(({ id }) => playedTournaments.has(id))
      .map(({ id, date }) => ({ kind: "tournament" as const, id, date })),
    ...matches
      .filter(({ id }) => playedMatches.has(id))
      .map(({ id, date }) => ({ kind: "match" as const, id, date })),
  ].sort(newestFirst);
  const next = mine.filter(({ date }) => date > today).at(-1);
  const last = mine.find(({ date }) => date <= today);

  const recent = <T extends DatedEvent>(
    kind: EventRef["kind"],
    events: T[],
    isShown: (event: T) => boolean,
  ): EventRef[] =>
    events
      .filter(({ date }) => date <= today)
      .filter(
        ({ id }) => !(activeEvent?.kind === kind && activeEvent.id === id),
      )
      .filter(isShown)
      .sort(newestFirst)
      .slice(0, LIST_LIMIT)
      .map(({ id }) => ({ kind, id }));

  return {
    headline: toRef(last?.date === today ? last : (next ?? last)),
    tournaments: recent(
      "tournament",
      tournaments,
      ({ id, clubId }) => clubIds.includes(clubId) || playedTournaments.has(id),
    ),
    matches: recent(
      "match",
      matches,
      ({ id, createdByPlayerId }) =>
        createdByPlayerId === playerId || playedMatches.has(id),
    ),
  };
}

function toRef(event: EventRef | undefined): EventRef | null {
  return event ? { kind: event.kind, id: event.id } : null;
}

function newestFirst(a: DatedEvent, b: DatedEvent) {
  return b.date.localeCompare(a.date) || b.id - a.id;
}
