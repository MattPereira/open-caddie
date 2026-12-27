import { describe, expect, it } from "vitest";

import { selectHeadline } from "./home-selection";

const base = {
  tournaments: [],
  matches: [],
  played: [],
  clubIds: [1],
  today: "2026-06-15",
};
const tournament = (id: number, date: string, clubId = 1) => ({
  id,
  date,
  clubId,
});
const match = (id: number, date: string) => ({ id, date });
const playedTournament = (tournamentId: number) => ({
  tournamentId,
  matchId: null,
});
const playedMatch = (matchId: number) => ({ tournamentId: null, matchId });

describe("the headline Event", () => {
  it("is the Player's soonest upcoming Event", () => {
    const headline = selectHeadline({
      ...base,
      tournaments: [
        tournament(1, "2026-06-30"),
        tournament(2, "2026-06-10"),
        tournament(3, "2026-06-25"),
      ],
      matches: [match(1, "2026-06-20"), match(2, "2026-06-16")],
      played: [
        playedTournament(1),
        playedTournament(2),
        playedTournament(3),
        playedMatch(1),
      ],
    });

    expect(headline).toEqual({ kind: "match", id: 1 });
  });

  it("is today's Event ahead of an upcoming one", () => {
    const headline = selectHeadline({
      ...base,
      tournaments: [tournament(1, "2026-06-16"), tournament(2, "2026-06-15")],
      played: [playedTournament(1), playedTournament(2)],
    });

    expect(headline).toEqual({ kind: "tournament", id: 2 });
  });

  it("is the Player's latest Event when none is coming up", () => {
    const headline = selectHeadline({
      ...base,
      tournaments: [tournament(1, "2026-06-01"), tournament(2, "2026-06-10")],
      played: [playedTournament(1), playedTournament(2)],
    });

    expect(headline).toEqual({ kind: "tournament", id: 2 });
  });

  it("is missing when the Player is in no Event", () => {
    const headline = selectHeadline({
      ...base,
      tournaments: [tournament(1, "2026-06-10")],
      played: [],
    });

    expect(headline).toBeNull();
  });
});

describe("the headline Event the Player isn't in", () => {
  it("is their Club's upcoming Tournament", () => {
    const headline = selectHeadline({
      ...base,
      tournaments: [tournament(1, "2026-06-20")],
    });

    expect(headline).toEqual({ kind: "tournament", id: 1 });
  });

  it("is today's Tournament ahead of an upcoming Event they're in", () => {
    const headline = selectHeadline({
      ...base,
      tournaments: [tournament(1, "2026-06-15")],
      matches: [match(1, "2026-06-16")],
      played: [playedMatch(1)],
    });

    expect(headline).toEqual({ kind: "tournament", id: 1 });
  });

  it("comes after an Event they're in on the same date", () => {
    const headline = selectHeadline({
      ...base,
      tournaments: [tournament(1, "2026-06-20"), tournament(2, "2026-06-20")],
      played: [playedTournament(2)],
    });

    expect(headline).toEqual({ kind: "tournament", id: 2 });
  });

  it("is the first created of two Events they're in on the same date", () => {
    const headline = selectHeadline({
      ...base,
      tournaments: [tournament(2, "2026-06-20"), tournament(1, "2026-06-20")],
      played: [playedTournament(1), playedTournament(2)],
    });

    expect(headline).toEqual({ kind: "tournament", id: 1 });
  });

  it("is ahead of their last Event", () => {
    const headline = selectHeadline({
      ...base,
      tournaments: [tournament(1, "2026-06-10"), tournament(2, "2026-06-20")],
      played: [playedTournament(1)],
    });

    expect(headline).toEqual({ kind: "tournament", id: 2 });
  });

  it("is never another Club's Tournament", () => {
    const headline = selectHeadline({
      ...base,
      tournaments: [tournament(1, "2026-06-20", 2)],
    });

    expect(headline).toBeNull();
  });

  it("is never a past Tournament", () => {
    const headline = selectHeadline({
      ...base,
      tournaments: [tournament(1, "2026-06-14")],
    });

    expect(headline).toBeNull();
  });
});
