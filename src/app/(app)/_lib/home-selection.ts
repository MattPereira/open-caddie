type DatedEvent = { id: number; date: string };

type HeadlineCandidate = DatedEvent & { isPlaying: boolean };

export type EventRef = { kind: "tournament" | "match"; id: number };

type SelectionInput = {
  tournaments: (DatedEvent & { clubId: number })[];
  matches: DatedEvent[];
  played: { tournamentId: number | null; matchId: number | null }[];
  clubIds: number[];
  today: string;
};

export function selectHeadline({
  tournaments,
  matches,
  played,
  clubIds,
  today,
}: SelectionInput): EventRef | null {
  const playedTournaments = new Set(played.map((round) => round.tournamentId));
  const playedMatches = new Set(played.map((round) => round.matchId));

  const mine = [
    ...tournaments
      .filter(({ id }) => playedTournaments.has(id))
      .map(({ id, date }) => ({ kind: "tournament" as const, id, date })),
    ...matches
      .filter(({ id }) => playedMatches.has(id))
      .map(({ id, date }) => ({ kind: "match" as const, id, date })),
  ].map((event) => ({ ...event, isPlaying: true }));
  const joinable = tournaments
    .filter(
      ({ id, clubId }) =>
        clubIds.includes(clubId) && !playedTournaments.has(id),
    )
    .map(({ id, date }) => ({
      kind: "tournament" as const,
      id,
      date,
      isPlaying: false,
    }));
  const soonest = [...mine, ...joinable]
    .filter(({ date }) => date >= today)
    .sort(soonestFirst)
    .at(0);
  const last = mine.sort(newestFirst).at(0);

  const headline = soonest ?? last;
  return headline ? { kind: headline.kind, id: headline.id } : null;
}

function soonestFirst(a: HeadlineCandidate, b: HeadlineCandidate) {
  return (
    a.date.localeCompare(b.date) ||
    Number(b.isPlaying) - Number(a.isPlaying) ||
    a.id - b.id
  );
}

function newestFirst(a: DatedEvent, b: DatedEvent) {
  return b.date.localeCompare(a.date) || b.id - a.id;
}
