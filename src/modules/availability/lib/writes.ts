import { and, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  availabilities,
  availabilityEmailOptOuts,
  availabilityEmails,
  availabilityRequestDays,
  availabilityRequests,
} from "@/db/schema";
import { parseDateOnly, toIsoDate } from "@/lib/dates";
import { pgCode } from "@/lib/pg-errors";
import { required } from "@/lib/required";
import { requirePlatformAdmin } from "@/modules/players/server";
import { getAskedPlayers } from "./asked-players";
import { isWeekendDay } from "./days";
import { daysStillToCome, findAvailabilityPath, findRequest } from "./requests";

type Refused = { ok: false; error: string };

export async function createAvailabilityRequest(
  actingPlayerId: string,
  { clubId, days }: { clubId: number; days: string[] },
  today: Date,
): Promise<{ ok: true; id: number; path: string } | Refused> {
  const admin = await requirePlatformAdmin(
    actingPlayerId,
    "Only Platform Admins can create Availability Requests.",
  );
  if (!admin.ok) return admin;

  if (days.length === 0) return refuse("Pick at least one day.");
  if (!days.every(isWeekendDay))
    return refuse("Every day must be a Saturday or Sunday.");
  if (days.some((day) => day <= toIsoDate(today)))
    return refuse("Every day must be after today.");

  try {
    const id = await db.transaction(async (tx) => {
      const [request] = await tx
        .insert(availabilityRequests)
        .values({ clubId, createdByPlayerId: actingPlayerId })
        .returning({ id: availabilityRequests.id });
      await tx.insert(availabilityRequestDays).values(
        [...new Set(days)].map((day) => ({
          requestId: request.id,
          day: parseDateOnly(day),
        })),
      );
      return request.id;
    });
    const path = required(
      await findAvailabilityPath(id),
      "the new request's path",
    );
    return { ok: true, id, path };
  } catch (e) {
    if (pgCode(e) === "23503") return refuse("Club not found.");
    throw e;
  }
}

type Answer = { requestId: number; canPlayDays: string[] };

export async function answerAvailabilityRequest(
  playerId: string,
  answer: Answer,
  today: Date,
): Promise<{ ok: true } | Refused> {
  return saveAnswer({ ...answer, playerId, enteredBy: playerId }, today);
}

export async function answerForPlayer(
  actingPlayerId: string,
  answer: Answer & { playerId: string },
  today: Date,
): Promise<{ ok: true } | Refused> {
  const admin = await requirePlatformAdmin(
    actingPlayerId,
    "Only Platform Admins can answer for another Player.",
  );
  if (!admin.ok) return admin;
  return saveAnswer({ ...answer, enteredBy: actingPlayerId }, today);
}

export async function setAvailabilityEmailOptOut(
  actingPlayerId: string,
  {
    clubId,
    playerId,
    hasOptedOut,
  }: { clubId: number; playerId: string; hasOptedOut: boolean },
): Promise<{ ok: true } | Refused> {
  const admin = await requirePlatformAdmin(
    actingPlayerId,
    "Only Platform Admins can change who is emailed about Availability.",
  );
  if (!admin.ok) return admin;
  if (!(await isAsked(clubId, playerId)))
    return refuse(
      "Only this Club's Club Members and past Guests are emailed about Availability.",
    );

  if (hasOptedOut) {
    await db
      .insert(availabilityEmailOptOuts)
      .values({ clubId, playerId })
      .onConflictDoNothing();
  } else {
    await db
      .delete(availabilityEmailOptOuts)
      .where(
        and(
          eq(availabilityEmailOptOuts.clubId, clubId),
          eq(availabilityEmailOptOuts.playerId, playerId),
        ),
      );
  }
  return { ok: true };
}

export async function recordAvailabilityEmails(
  requestId: number,
  emails: { playerId: string; resendId: string }[],
): Promise<void> {
  await db
    .insert(availabilityEmails)
    .values(emails.map((email) => ({ requestId, ...email })));
}

async function saveAnswer(
  {
    requestId,
    playerId,
    canPlayDays,
    enteredBy,
  }: Answer & { playerId: string; enteredBy: string },
  today: Date,
): Promise<{ ok: true } | Refused> {
  const request = await findRequest(requestId);
  if (!request) return refuse("Availability Request not found.");

  if (!(await isAsked(request.clubId, playerId)))
    return refuse("Only this Club's Club Members and past Guests can answer.");

  if (canPlayDays.some((day) => !request.days.includes(day)))
    return refuse("That day isn't in this Availability Request.");

  const openDays = daysStillToCome(request.days, today);
  if (
    openDays.length === 0 ||
    canPlayDays.some((day) => !openDays.includes(day))
  )
    return refuse("That day has passed. Reload the page to see what's left.");

  await db
    .insert(availabilities)
    .values(
      openDays.map((day) => ({
        clubId: request.clubId,
        playerId,
        day: parseDateOnly(day),
        canPlay: canPlayDays.includes(day),
        enteredByPlayerId: enteredBy,
      })),
    )
    .onConflictDoUpdate({
      target: [
        availabilities.clubId,
        availabilities.playerId,
        availabilities.day,
      ],
      set: {
        canPlay: sql`excluded.can_play`,
        enteredByPlayerId: sql`excluded.entered_by_player_id`,
        updatedAt: sql`excluded.updated_at`,
      },
    });
  return { ok: true };
}

async function isAsked(clubId: number, playerId: string): Promise<boolean> {
  const asked = await getAskedPlayers(clubId);
  return asked.some((player) => player.playerId === playerId);
}

function refuse(error: string): Refused {
  return { ok: false, error };
}
