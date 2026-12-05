import { eq, type SQL } from "drizzle-orm";

import { db, type Transaction } from "@/db";
import { matches, rounds, tournaments } from "@/db/schema";

export type EventKind = "tournament" | "match";

/** Matches have no tee column, so the caller supplies their starting tee. */
export type EventRef =
  | { tournamentId: number }
  | { matchId: number; teeId: number };

/** The course, date and starting tee an Event fixes for its Rounds. */
export type EventSchedule = {
  courseId: number;
  date: Date;
  /** Null for a Match, which stores no tee. */
  teeId: number | null;
};

type EventKindConfig = {
  notFoundError: string;
  path: (eventId: number) => string;
  roundsOf: (eventId: number) => SQL;
  /** A subquery for the Event's course id, so reads can use it inline. */
  courseOf: (eventId: number) => unknown;
  readCourseId: (eventId: number) => Promise<number | null>;
  /**
   * Reads the Event row under a lock: "update" while editing it, "share" to
   * wait out an edit in flight.
   */
  readSchedule: (
    tx: Transaction,
    eventId: number,
    lock: "update" | "share",
  ) => Promise<EventSchedule | null>;
  eventColumns: (eventId: number) => {
    tournamentId: number | null;
    matchId: number | null;
  };
};

const tournamentCourseOf = (eventId: number) =>
  db
    .select({ id: tournaments.courseId })
    .from(tournaments)
    .where(eq(tournaments.id, eventId));

const matchCourseOf = (eventId: number) =>
  db
    .select({ id: matches.courseId })
    .from(matches)
    .where(eq(matches.id, eventId));

export const EVENT_KINDS = {
  tournament: {
    notFoundError: "Tournament not found.",
    path: (eventId) => `/tournaments/${eventId}`,
    roundsOf: (eventId) => eq(rounds.tournamentId, eventId),
    courseOf: tournamentCourseOf,
    readCourseId: async (eventId) =>
      (await tournamentCourseOf(eventId).limit(1))[0]?.id ?? null,
    readSchedule: async (tx, eventId, lock) => {
      const [event] = await tx
        .select({
          courseId: tournaments.courseId,
          date: tournaments.date,
          teeId: tournaments.teeId,
        })
        .from(tournaments)
        .where(eq(tournaments.id, eventId))
        .for(lock);
      return event ?? null;
    },
    eventColumns: (eventId) => ({ tournamentId: eventId, matchId: null }),
  },
  match: {
    notFoundError: "Match not found.",
    path: (eventId) => `/matches/${eventId}`,
    roundsOf: (eventId) => eq(rounds.matchId, eventId),
    courseOf: matchCourseOf,
    readCourseId: async (eventId) =>
      (await matchCourseOf(eventId).limit(1))[0]?.id ?? null,
    readSchedule: async (tx, eventId, lock) => {
      const [event] = await tx
        .select({ courseId: matches.courseId, date: matches.date })
        .from(matches)
        .where(eq(matches.id, eventId))
        .for(lock);
      return event ? { ...event, teeId: null } : null;
    },
    eventColumns: (eventId) => ({ tournamentId: null, matchId: eventId }),
  },
} satisfies Record<EventKind, EventKindConfig>;

export function eventOf(ref: EventRef): { kind: EventKind; id: number } {
  return "tournamentId" in ref
    ? { kind: "tournament", id: ref.tournamentId }
    : { kind: "match", id: ref.matchId };
}
