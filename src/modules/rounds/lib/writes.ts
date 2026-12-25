import { and, eq, exists, isNotNull, not, or, sql } from "drizzle-orm";

import { db, type Transaction } from "@/db";
import {
  greenies,
  players,
  roundScores,
  rounds,
  seasons,
  tournaments,
} from "@/db/schema";
import { isClubMember } from "@/modules/clubs/server";
import { getCourseIdByHandle, isTeeForCourse } from "@/modules/courses/server";
import { parseDateOnly } from "@/lib/dates";
import { required } from "@/lib/required";
import { pgCode } from "@/lib/pg-errors";
import { displayName } from "@/modules/players";
import {
  CANNOT_MANAGE_ROUND,
  ROUND_NOT_FOUND,
  readRoundAccess,
  type RoundManageFailure,
} from "./access";
import {
  EVENT_KINDS,
  eventOf,
  type EventRef,
  type EventSchedule,
} from "./events";

type InsertedRound = { id: number; playerId: string };

export type CreateRoundValues = {
  courseHandle: string;
  date: string;
  tournamentId: number | null;
  teeId: number | null;
};

export type CreateRoundResult =
  | { ok: true; roundId: number }
  | { ok: false; error: string };

export type DeleteRoundResult = { ok: true } | RoundManageFailure;

const CANNOT_DELETE_ROUND = {
  ...CANNOT_MANAGE_ROUND,
  error: "You can't delete this Round.",
} as const;

export async function createRound(
  playerId: string,
  values: CreateRoundValues,
  today: Date,
): Promise<CreateRoundResult> {
  const { courseHandle, date, tournamentId, teeId } = values;

  if (tournamentId != null) {
    return joinTournament(playerId, tournamentId, today);
  }

  const courseId = await getCourseIdByHandle(courseHandle);
  if (!courseId) {
    return { ok: false, error: "Course not found." };
  }
  if (teeId == null) {
    return { ok: false, error: "Tees are required." };
  }
  if (!(await isTeeForCourse(teeId, courseId))) {
    return {
      ok: false,
      error: "Selected tees do not belong to this course.",
    };
  }
  const [row] = await db
    .insert(rounds)
    .values({ playerId, courseId, teeId, date: parseDateOnly(date) })
    .returning({ id: rounds.id });
  return { ok: true, roundId: row.id };
}

export async function joinTournament(
  playerId: string,
  tournamentId: number,
  today: Date,
): Promise<CreateRoundResult> {
  try {
    return await db.transaction(async (tx): Promise<CreateRoundResult> => {
      const event = await readEventRoundValues(tx, { tournamentId });
      if (!event) return { ok: false, error: TOURNAMENT_NOT_FOUND };
      const refusal = await refuseTournamentEntry(
        tx,
        playerId,
        tournamentId,
        today,
      );
      if (refusal) return { ok: false, error: refusal };
      const [row] = await tx
        .insert(rounds)
        .values({ ...event, playerId })
        .returning({ id: rounds.id });
      return { ok: true, roundId: row.id };
    });
  } catch (e: unknown) {
    if (pgCode(e) === "23505") {
      return { ok: false, error: ALREADY_IN_TOURNAMENT };
    }
    throw e;
  }
}

export async function canJoinTournament(
  playerId: string,
  tournamentId: number,
  today: Date,
): Promise<boolean> {
  return (
    (await refuseTournamentEntry(db, playerId, tournamentId, today)) === null
  );
}

const TOURNAMENT_NOT_FOUND = "Tournament not found.";
const ALREADY_IN_TOURNAMENT = "You already have a round for this tournament.";

async function refuseTournamentEntry(
  tx: Transaction | typeof db,
  playerId: string,
  tournamentId: number,
  today: Date,
): Promise<string | null> {
  const [entry] = await tx
    .select({
      date: tournaments.date,
      hasRound: exists(
        tx
          .select()
          .from(rounds)
          .where(
            and(
              eq(rounds.tournamentId, tournaments.id),
              eq(rounds.playerId, playerId),
            ),
          ),
      ),
      isClubMember: isClubMember(playerId, seasons.clubId),
    })
    .from(tournaments)
    .innerJoin(seasons, eq(seasons.id, tournaments.seasonId))
    .where(eq(tournaments.id, tournamentId));
  if (!entry) return TOURNAMENT_NOT_FOUND;
  if (entry.hasRound) return ALREADY_IN_TOURNAMENT;
  if (entry.date < today) {
    return "This Tournament has already been played.";
  }
  return entry.isClubMember
    ? null
    : "Only Club Members can join this Tournament. Ask a Platform Admin to add you.";
}

export async function deleteRound(
  playerId: string,
  roundId: number,
): Promise<DeleteRoundResult> {
  const access = await readRoundAccess(playerId, roundId);
  if (!access?.canScore) return ROUND_NOT_FOUND;
  if (!access.canManage) return CANNOT_DELETE_ROUND;

  const deleted = await db.transaction(async (tx) => {
    const [round] = await tx
      .select({ tournamentId: rounds.tournamentId, matchId: rounds.matchId })
      .from(rounds)
      .where(eq(rounds.id, roundId));
    if (!round) return [];
    if (round.matchId != null) {
      await EVENT_KINDS.match.readSchedule(tx, round.matchId, "share");
    } else if (round.tournamentId != null) {
      await EVENT_KINDS.tournament.readSchedule(
        tx,
        round.tournamentId,
        "share",
      );
    }
    return tx
      .delete(rounds)
      .where(eq(rounds.id, roundId))
      .returning({ id: rounds.id });
  });
  if (deleted.length === 0) return ROUND_NOT_FOUND;

  return { ok: true };
}

export async function insertEventRounds(
  tx: Transaction,
  event: EventRef,
  playerIds: string[],
): Promise<InsertedRound[]> {
  if (playerIds.length === 0) return [];

  const values = await readEventRoundValues(tx, event);
  if (!values) throw new Error("Event not found.");

  return tx
    .insert(rounds)
    .values(playerIds.map((playerId) => ({ ...values, playerId })))
    .onConflictDoNothing()
    .returning({ id: rounds.id, playerId: rounds.playerId });
}

export type TournamentSkinsChoiceResult =
  | { ok: true }
  | { ok: false; error: string };

export async function setPlaysTournamentSkins(
  roundId: number,
  playsTournamentSkins: boolean,
): Promise<TournamentSkinsChoiceResult> {
  const [updated] = await db
    .update(rounds)
    .set({ playsTournamentSkins })
    .where(and(eq(rounds.id, roundId), isNotNull(rounds.tournamentId)))
    .returning({ id: rounds.id });
  if (updated) return { ok: true };

  const roundExists = (await db.$count(rounds, eq(rounds.id, roundId))) > 0;
  return roundExists
    ? { ok: false, error: "That Round isn't in a Tournament." }
    : { ok: false, error: "Player's round not found." };
}

export type EditEventResult = { ok: true } | { ok: false; error: string };

export async function editEvent(
  event: EventRef,
  edit: (tx: Transaction, previous: EventSchedule) => Promise<string | null>,
): Promise<EditEventResult> {
  const { kind, id } = eventOf(event);
  try {
    await db.transaction(async (tx) => {
      const previous = await EVENT_KINDS[kind].readSchedule(tx, id, "update");
      if (!previous)
        throw new EventEditRefusal(EVENT_KINDS[kind].notFoundError);
      const refused = await edit(tx, previous);
      if (refused != null) throw new EventEditRefusal(refused);
      await syncEventRounds(tx, event, previous);
    });
  } catch (e: unknown) {
    if (e instanceof EventEditRefusal) return { ok: false, error: e.message };
    throw e;
  }
  return { ok: true };
}

class EventEditRefusal extends Error {}

async function syncEventRounds(
  tx: Transaction,
  event: EventRef,
  previous: EventSchedule,
): Promise<void> {
  const values = await readEventRoundValues(tx, event);
  if (!values) throw new Error("Event not found.");

  const { kind, id } = eventOf(event);
  const inEvent = EVENT_KINDS[kind].roundsOf(id);

  if (values.courseId !== previous.courseId) {
    const locked = await tx
      .select({ id: rounds.id })
      .from(rounds)
      .where(inEvent)
      .orderBy(rounds.id)
      .for("update");
    const moved = await tx
      .update(rounds)
      .set({ courseId: values.courseId, teeId: values.teeId })
      .where(and(inEvent, not(hasScoresOrGreenies(tx))))
      .returning({ id: rounds.id });
    if (moved.length !== locked.length) {
      const blocking = await tx
        .select({
          firstName: players.firstName,
          lastName: players.lastName,
          username: players.username,
          image: players.image,
        })
        .from(rounds)
        .innerJoin(players, eq(players.id, rounds.playerId))
        .where(and(inEvent, hasScoresOrGreenies(tx)));
      throw new EventEditRefusal(
        blocking.length === 0
          ? "Can't change the course: a Round already has scores or Greenies."
          : `Can't change the course: ${blocking.map(displayName).join(", ")} already ${blocking.length === 1 ? "has" : "have"} scores or Greenies.`,
      );
    }
  } else if (previous.teeId != null && values.teeId !== previous.teeId) {
    await tx
      .update(rounds)
      .set({ teeId: values.teeId })
      .where(
        and(
          inEvent,
          eq(rounds.teeId, previous.teeId),
          not(hasScoresOrGreenies(tx)),
        ),
      );
  }

  if (values.date.getTime() !== previous.date.getTime()) {
    await tx.update(rounds).set({ date: values.date }).where(inEvent);
  }
}

function hasScoresOrGreenies(tx: Transaction) {
  const hasScores = exists(
    tx
      .select({ one: sql`1` })
      .from(roundScores)
      .where(
        and(
          eq(roundScores.roundId, rounds.id),
          or(isNotNull(roundScores.strokes), isNotNull(roundScores.putts)),
        ),
      ),
  );
  const hasGreenies = exists(
    tx
      .select({ one: sql`1` })
      .from(greenies)
      .where(eq(greenies.roundId, rounds.id)),
  );
  return sql<boolean>`(${hasScores} or ${hasGreenies})`;
}

export async function deleteEventRounds(
  tx: Transaction,
  event: { matchId: number },
): Promise<void> {
  await tx.delete(rounds).where(eq(rounds.matchId, event.matchId));
}

async function readEventRoundValues(tx: Transaction, event: EventRef) {
  const { kind, id } = eventOf(event);
  const schedule = await EVENT_KINDS[kind].readSchedule(tx, id, "share");
  if (!schedule) return null;
  return {
    courseId: schedule.courseId,
    date: schedule.date,
    teeId: "teeId" in event ? event.teeId : required(schedule.teeId, "tee"),
    ...EVENT_KINDS[kind].eventColumns(id),
  };
}
