import { and, asc, desc, eq, gte, inArray, max } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { db } from "@/db";
import {
  availabilities,
  availabilityRequestDays,
  availabilityRequests,
  clubs,
  players,
} from "@/db/schema";
import { parseDateOnly, toIsoDate } from "@/lib/dates";
import { displayName } from "@/modules/players";
import { clubsAskingPlayers, getAskedPlayers } from "./asked-players";
import { daysStillToCome, findRequest } from "./requests";

export type AvailabilityRequestView = NonNullable<
  Awaited<ReturnType<typeof getAvailabilityRequest>>
>;

export async function getCurrentAvailabilityRequestId(
  clubId: number,
  today: Date,
): Promise<number | null> {
  const [current] = await db
    .select({ id: availabilityRequests.id })
    .from(availabilityRequests)
    .innerJoin(
      availabilityRequestDays,
      eq(availabilityRequestDays.requestId, availabilityRequests.id),
    )
    .where(
      and(
        eq(availabilityRequests.clubId, clubId),
        gte(availabilityRequestDays.day, today),
      ),
    )
    .orderBy(desc(availabilityRequests.id))
    .limit(1);
  return current?.id ?? null;
}

export type UnansweredAvailabilityRequest = Awaited<
  ReturnType<typeof getUnansweredAvailabilityRequests>
>[number];

export async function getUnansweredAvailabilityRequests(
  playerId: string,
  today: Date,
) {
  const asked = clubsAskingPlayers();
  const current = db
    .select({ id: max(availabilityRequests.id).as("current_id") })
    .from(availabilityRequests)
    .innerJoin(
      availabilityRequestDays,
      eq(availabilityRequestDays.requestId, availabilityRequests.id),
    )
    .innerJoin(asked, eq(asked.clubId, availabilityRequests.clubId))
    .where(
      and(
        eq(asked.playerId, playerId),
        gte(availabilityRequestDays.day, today),
      ),
    )
    .groupBy(availabilityRequests.clubId);
  const rows = await db
    .select({
      id: availabilityRequests.id,
      clubHandle: clubs.handle,
      clubName: clubs.name,
      clubLogo: clubs.logo,
      day: availabilityRequestDays.day,
      answeredDay: availabilities.day,
    })
    .from(availabilityRequests)
    .innerJoin(clubs, eq(clubs.id, availabilityRequests.clubId))
    .innerJoin(
      availabilityRequestDays,
      eq(availabilityRequestDays.requestId, availabilityRequests.id),
    )
    .leftJoin(
      availabilities,
      and(
        eq(availabilities.clubId, availabilityRequests.clubId),
        eq(availabilities.playerId, playerId),
        eq(availabilities.day, availabilityRequestDays.day),
      ),
    )
    .where(
      and(
        inArray(availabilityRequests.id, current),
        gte(availabilityRequestDays.day, today),
      ),
    )
    .orderBy(asc(clubs.name), asc(clubs.id), asc(availabilityRequestDays.day));

  return [...Map.groupBy(rows, (row) => row.id).values()]
    .filter((days) => days.some(({ answeredDay }) => answeredDay === null))
    .map((days) => {
      const [{ id, clubHandle, clubName, clubLogo }] = days;
      return {
        id,
        clubHandle,
        clubName,
        clubLogo,
        days: days.map(({ day }) => ({ day: toIsoDate(day) })),
      };
    });
}

export async function getAvailabilityRequest(
  requestId: number,
  {
    clubId,
    viewerId,
    today,
  }: { clubId: number; viewerId: string | null; today: Date },
) {
  const request = await findRequest(requestId);
  if (!request || request.clubId !== clubId) return null;

  const openDays = daysStillToCome(request.days, today);
  const [askedPlayers, answers] = await Promise.all([
    getAskedPlayers(clubId),
    getAnswers(clubId, openDays),
  ]);
  const asked = askedPlayers
    .map((player) => {
      const own = answers.filter((a) => a.playerId === player.playerId);
      return {
        playerId: player.playerId,
        name: displayName(player),
        answers: own,
        hasAnswered: openDays.length > 0 && own.length === openDays.length,
      };
    })
    .toSorted((a, b) => a.name.localeCompare(b.name));
  const viewer = asked.find((player) => player.playerId === viewerId);

  return {
    id: request.id,
    days: openDays.map((day) => ({
      day,
      canPlay: asked.flatMap(({ playerId, name, answers: own }) => {
        const answer = own.find((a) => a.day === day && a.canPlay);
        return answer ? [{ playerId, name, enteredBy: answer.enteredBy }] : [];
      }),
    })),
    askedCount: asked.length,
    answeredCount: asked.filter((player) => player.hasAnswered).length,
    viewer: viewer
      ? {
          playerId: viewer.playerId,
          hasAnswered: viewer.hasAnswered,
          canPlayDays: viewer.answers
            .filter((answer) => answer.canPlay)
            .map((answer) => answer.day),
        }
      : null,
  };
}

async function getAnswers(clubId: number, days: string[]) {
  const enterers = alias(players, "enterers");
  const rows = await db
    .select({
      playerId: availabilities.playerId,
      day: availabilities.day,
      canPlay: availabilities.canPlay,
      enterer: {
        playerId: enterers.id,
        firstName: enterers.firstName,
        lastName: enterers.lastName,
        username: enterers.username,
      },
    })
    .from(availabilities)
    .leftJoin(enterers, eq(enterers.id, availabilities.enteredByPlayerId))
    .where(
      and(
        eq(availabilities.clubId, clubId),
        inArray(availabilities.day, days.map(parseDateOnly)),
      ),
    )
    .orderBy(availabilities.day);
  return rows.map(({ playerId, day, canPlay, enterer }) => ({
    playerId,
    day: toIsoDate(day),
    canPlay,
    enteredBy:
      enterer && enterer.playerId !== playerId ? displayName(enterer) : null,
  }));
}
