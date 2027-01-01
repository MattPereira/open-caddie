import { and, asc, eq, gte, inArray } from "drizzle-orm";

import { db } from "@/db";
import {
  availabilities,
  availabilityEmails,
  availabilityRequestDays,
  clubs,
} from "@/db/schema";
import { parseDateOnly, toIsoDate } from "@/lib/dates";
import { displayName } from "@/modules/players";
import { hasPlatformAdminRole } from "@/modules/players/server";
import {
  clubsAskingPlayers,
  getAskedPlayers,
  getOptedOutPlayerIds,
} from "./asked-players";
import { upcomingWeekendDays } from "./days";
import { currentRequests, daysStillToCome, findRequest } from "./requests";

export type AvailabilityRequestView = NonNullable<
  Awaited<ReturnType<typeof getAvailabilityRequest>>
>;
export type AskedPlayer = NonNullable<
  AvailabilityRequestView["askedPlayers"]
>[number];

export async function getCurrentAvailabilityRequestId(
  clubId: number,
  today: Date,
): Promise<number | null> {
  const current = currentRequests(today);
  const [request] = await db
    .select({ id: current.id })
    .from(current)
    .where(eq(current.clubId, clubId));
  return request?.id ?? null;
}

export type PlayerAvailabilityRequest = Awaited<
  ReturnType<typeof getPlayerAvailabilityRequests>
>[number];

export async function getPlayerAvailabilityRequests(
  playerId: string,
  today: Date,
) {
  const asked = clubsAskingPlayers();
  const current = currentRequests(today);
  const rows = await db
    .select({
      id: availabilityRequestDays.requestId,
      clubHandle: clubs.handle,
      clubName: clubs.name,
      clubLogo: clubs.logo,
      day: availabilityRequestDays.day,
      canPlay: availabilities.canPlay,
    })
    .from(current)
    .innerJoin(
      asked,
      and(eq(asked.clubId, current.clubId), eq(asked.playerId, playerId)),
    )
    .innerJoin(clubs, eq(clubs.id, current.clubId))
    .innerJoin(
      availabilityRequestDays,
      and(
        eq(availabilityRequestDays.requestId, current.id),
        gte(availabilityRequestDays.day, today),
      ),
    )
    .leftJoin(
      availabilities,
      and(
        eq(availabilities.clubId, current.clubId),
        eq(availabilities.playerId, playerId),
        eq(availabilities.day, availabilityRequestDays.day),
      ),
    )
    .orderBy(asc(clubs.name), asc(clubs.id), asc(availabilityRequestDays.day));

  return [...Map.groupBy(rows, (row) => row.id).values()].map((days) => {
    const [{ id, clubHandle, clubName, clubLogo }] = days;
    return {
      id,
      clubHandle,
      clubName,
      clubLogo,
      days: days.map(({ day }) => ({ day: toIsoDate(day) })),
      hasAnswered: days.every(({ canPlay }) => canPlay !== null),
      canPlayCount: days.filter(({ canPlay }) => canPlay).length,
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
  const [askedRows, answers, emails] = await Promise.all([
    getAskedPlayers(clubId),
    getAnswers(clubId, openDays),
    getEmailsForPlatformAdmin(viewerId, request),
  ]);
  const asked = askedRows
    .map((player) => {
      const own = answers.filter((a) => a.playerId === player.playerId);
      return {
        playerId: player.playerId,
        name: displayName(player),
        canPlayDays: own.filter((a) => a.canPlay).map((a) => a.day),
        hasAnswered: openDays.length > 0 && own.length === openDays.length,
      };
    })
    .toSorted((a, b) => a.name.localeCompare(b.name));
  const viewer = asked.find((player) => player.playerId === viewerId);

  return {
    id: request.id,
    days: openDays.map((day) => ({
      day,
      canPlay: asked
        .filter(({ canPlayDays }) => canPlayDays.includes(day))
        .map(({ playerId, name }) => ({ playerId, name })),
    })),
    askedCount: asked.length,
    answeredCount: asked.filter((player) => player.hasAnswered).length,
    viewer: viewer
      ? {
          playerId: viewer.playerId,
          hasAnswered: viewer.hasAnswered,
          canPlayDays: viewer.canPlayDays,
        }
      : null,
    askedPlayers:
      emails &&
      asked
        .map(({ playerId, name, hasAnswered, canPlayDays }) => ({
          playerId,
          name,
          hasAnswered,
          canPlayDays,
          isEmailed: emails.sentTo.has(playerId),
          hasOptedOut: emails.optedOut.has(playerId),
        }))
        .toSorted((a, b) => Number(a.hasAnswered) - Number(b.hasAnswered)),
  };
}

export async function getAvailabilitySendPlan(
  viewerId: string,
  clubId: number,
  today: Date,
) {
  if (!(await hasPlatformAdminRole(viewerId))) return null;
  const [asked, optedOut] = await Promise.all([
    getAskedPlayers(clubId),
    getOptedOutPlayerIds(clubId),
  ]);
  const optedIn = asked.filter(({ playerId }) => !optedOut.has(playerId));
  const emailedCount = optedIn.filter(({ email }) => email?.trim()).length;
  return {
    days: upcomingWeekendDays(today),
    emailedCount,
    optedOutCount: asked.length - optedIn.length,
    noEmailCount: optedIn.length - emailedCount,
  };
}

async function getEmailsForPlatformAdmin(
  viewerId: string | null,
  request: { id: number; clubId: number },
) {
  if (!viewerId || !(await hasPlatformAdminRole(viewerId))) return null;
  const [sent, optedOut] = await Promise.all([
    db
      .select({ playerId: availabilityEmails.playerId })
      .from(availabilityEmails)
      .where(eq(availabilityEmails.requestId, request.id)),
    getOptedOutPlayerIds(request.clubId),
  ]);
  return {
    sentTo: new Set(sent.map(({ playerId }) => playerId)),
    optedOut,
  };
}

async function getAnswers(clubId: number, days: string[]) {
  const rows = await db
    .select({
      playerId: availabilities.playerId,
      day: availabilities.day,
      canPlay: availabilities.canPlay,
    })
    .from(availabilities)
    .where(
      and(
        eq(availabilities.clubId, clubId),
        inArray(availabilities.day, days.map(parseDateOnly)),
      ),
    )
    .orderBy(availabilities.day);
  return rows.map(({ playerId, day, canPlay }) => ({
    playerId,
    day: toIsoDate(day),
    canPlay,
  }));
}
