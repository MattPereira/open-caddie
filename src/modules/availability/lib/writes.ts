import { sql } from "drizzle-orm";

import { db } from "@/db";
import {
  availabilities,
  availabilityRequestDays,
  availabilityRequests,
} from "@/db/schema";
import { parseDateOnly, toIsoDate } from "@/lib/dates";
import { pgCode } from "@/lib/pg-errors";
import { requirePlatformAdmin } from "@/modules/players/server";
import { getAskedPlayers } from "./asked-players";
import { isWeekendDay } from "./days";
import { daysStillToCome, findRequest } from "./requests";

type Refused = { ok: false; error: string };

/** @internal The seed and tests create Availability Requests through it. */
export async function createAvailabilityRequest(
  actingPlayerId: string,
  { clubId, days }: { clubId: number; days: string[] },
  today: Date,
): Promise<{ ok: true; id: number } | Refused> {
  const admin = await requirePlatformAdmin(
    actingPlayerId,
    "Only Platform Admins can send Availability Requests.",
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
    return { ok: true, id };
  } catch (e) {
    if (pgCode(e) === "23503") return refuse("Club not found.");
    throw e;
  }
}

export async function answerAvailabilityRequest(
  playerId: string,
  { requestId, canPlayDays }: { requestId: number; canPlayDays: string[] },
  today: Date,
): Promise<{ ok: true } | Refused> {
  const request = await findRequest(requestId);
  if (!request) return refuse("Availability Request not found.");

  const asked = await getAskedPlayers(request.clubId);
  if (!asked.some((player) => player.playerId === playerId))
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
        enteredByPlayerId: playerId,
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

function refuse(error: string): Refused {
  return { ok: false, error };
}
