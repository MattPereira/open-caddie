import { describe, expect, it } from "vitest";

import { selectHomeEvents } from "./home-selection";

const base = {
  tournaments: [],
  matches: [],
  played: [],
  clubIds: [1],
  playerId: "me",
  today: "2026-06-15",
  activeEvent: null,
};
const tournament = (id: number, date: string, clubId = 1) => ({
  id,
  date,
  clubId,
});
const match = (id: number, date: string, createdByPlayerId = "other") => ({
  id,
  date,
  createdByPlayerId,
});
const playedTournament = (tournamentId: number) => ({
  tournamentId,
  matchId: null,
});
const playedMatch = (matchId: number) => ({ tournamentId: null, matchId });

describe("the headline Event", () => {
  it("is the Player's soonest upcoming Event", () => {
    const { headline } = selectHomeEvents({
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
    const { headline } = selectHomeEvents({
      ...base,
      tournaments: [tournament(1, "2026-06-16"), tournament(2, "2026-06-15")],
      played: [playedTournament(1), playedTournament(2)],
    });

    expect(headline).toEqual({ kind: "tournament", id: 2 });
  });

  it("is the Player's latest Event when none is coming up", () => {
    const { headline } = selectHomeEvents({
      ...base,
      tournaments: [tournament(1, "2026-06-01"), tournament(2, "2026-06-10")],
      played: [playedTournament(1), playedTournament(2)],
    });

    expect(headline).toEqual({ kind: "tournament", id: 2 });
  });

  it("is missing when the Player is in no Event", () => {
    const { headline } = selectHomeEvents({
      ...base,
      tournaments: [tournament(1, "2026-06-10")],
      played: [{ tournamentId: null, matchId: null }],
    });

    expect(headline).toBeNull();
  });
});

describe("the headline Event the Player isn't in", () => {
  it("is their Club's upcoming Tournament", () => {
    const { headline } = selectHomeEvents({
      ...base,
      tournaments: [tournament(1, "2026-06-20")],
    });

    expect(headline).toEqual({ kind: "tournament", id: 1 });
  });

  it("is today's Tournament ahead of an upcoming Event they're in", () => {
    const { headline } = selectHomeEvents({
      ...base,
      tournaments: [tournament(1, "2026-06-15")],
      matches: [match(1, "2026-06-16")],
      played: [playedMatch(1)],
    });

    expect(headline).toEqual({ kind: "tournament", id: 1 });
  });

  it("comes after an Event they're in on the same date", () => {
    const { headline } = selectHomeEvents({
      ...base,
      tournaments: [tournament(1, "2026-06-20"), tournament(2, "2026-06-20")],
      played: [playedTournament(2)],
    });

    expect(headline).toEqual({ kind: "tournament", id: 2 });
  });

  it("is the first created of two Events they're in on the same date", () => {
    const { headline } = selectHomeEvents({
      ...base,
      tournaments: [tournament(2, "2026-06-20"), tournament(1, "2026-06-20")],
      played: [playedTournament(1), playedTournament(2)],
    });

    expect(headline).toEqual({ kind: "tournament", id: 1 });
  });

  it("is ahead of their last Event", () => {
    const { headline } = selectHomeEvents({
      ...base,
      tournaments: [tournament(1, "2026-06-10"), tournament(2, "2026-06-20")],
      played: [playedTournament(1)],
    });

    expect(headline).toEqual({ kind: "tournament", id: 2 });
  });

  it("is never another Club's Tournament", () => {
    const { headline } = selectHomeEvents({
      ...base,
      tournaments: [tournament(1, "2026-06-20", 2)],
    });

    expect(headline).toBeNull();
  });

  it("is never a past Tournament", () => {
    const { headline } = selectHomeEvents({
      ...base,
      tournaments: [tournament(1, "2026-06-14")],
    });

    expect(headline).toBeNull();
  });
});

describe("the recent lists", () => {
  it("hold the Player's Clubs' Tournaments and ones they played in elsewhere", () => {
    const { tournaments } = selectHomeEvents({
      ...base,
      tournaments: [
        tournament(1, "2026-06-10"),
        tournament(2, "2026-06-11", 2),
        tournament(3, "2026-06-12", 2),
      ],
      played: [playedTournament(3)],
    });

    expect(tournaments.map(({ id }) => id)).toEqual([3, 1]);
  });

  it("hold the Matches the Player played in or created", () => {
    const { matches } = selectHomeEvents({
      ...base,
      matches: [
        match(1, "2026-06-10"),
        match(2, "2026-06-11", "me"),
        match(3, "2026-06-12"),
      ],
      played: [playedMatch(1)],
    });

    expect(matches).toEqual([
      { kind: "match", id: 2 },
      { kind: "match", id: 1 },
    ]);
  });

  it("show the newest three, today's included and upcoming ones left out", () => {
    const { tournaments } = selectHomeEvents({
      ...base,
      tournaments: [
        tournament(1, "2026-06-01"),
        tournament(2, "2026-06-16"),
        tournament(3, "2026-06-15"),
        tournament(4, "2026-06-10"),
        tournament(5, "2026-06-10"),
      ],
    });

    expect(tournaments.map(({ id }) => id)).toEqual([3, 5, 4]);
  });

  it("leave out only the Event of the active Round", () => {
    const { tournaments, matches } = selectHomeEvents({
      ...base,
      tournaments: [tournament(7, "2026-06-15"), tournament(8, "2026-06-14")],
      matches: [match(7, "2026-06-15", "me")],
      activeEvent: { kind: "tournament", id: 7 },
    });

    expect(tournaments.map(({ id }) => id)).toEqual([8]);
    expect(matches.map(({ id }) => id)).toEqual([7]);
  });

  it("leave out the active Round's Match", () => {
    const { matches } = selectHomeEvents({
      ...base,
      matches: [match(7, "2026-06-15", "me"), match(8, "2026-06-14", "me")],
      activeEvent: { kind: "match", id: 7 },
    });

    expect(matches.map(({ id }) => id)).toEqual([8]);
  });
});
