import { asc, eq, gte, max } from "drizzle-orm";

import { db } from "@/db";
import {
  availabilityRequestDays,
  availabilityRequests,
  clubs,
} from "@/db/schema";
import { toIsoDate } from "@/lib/dates";

export async function findRequest(requestId: number) {
  const rows = await db
    .select({
      clubId: availabilityRequests.clubId,
      day: availabilityRequestDays.day,
    })
    .from(availabilityRequests)
    .innerJoin(
      availabilityRequestDays,
      eq(availabilityRequestDays.requestId, availabilityRequests.id),
    )
    .where(eq(availabilityRequests.id, requestId))
    .orderBy(asc(availabilityRequestDays.day));
  if (rows.length === 0) return null;
  return {
    id: requestId,
    clubId: rows[0].clubId,
    days: rows.map(({ day }) => toIsoDate(day)),
  };
}

export function availabilityPath(request: { id: number; clubHandle: string }) {
  return `/clubs/${request.clubHandle}/availability/${request.id}`;
}

export async function findAvailabilityPath(requestId: number) {
  const [found] = await db
    .select({ id: availabilityRequests.id, clubHandle: clubs.handle })
    .from(availabilityRequests)
    .innerJoin(clubs, eq(clubs.id, availabilityRequests.clubId))
    .where(eq(availabilityRequests.id, requestId))
    .limit(1);
  return found ? availabilityPath(found) : null;
}

export function currentRequests(today: Date) {
  return db
    .select({
      clubId: availabilityRequests.clubId,
      id: max(availabilityRequests.id).as("current_id"),
    })
    .from(availabilityRequests)
    .innerJoin(
      availabilityRequestDays,
      eq(availabilityRequestDays.requestId, availabilityRequests.id),
    )
    .where(gte(availabilityRequestDays.day, today))
    .groupBy(availabilityRequests.clubId)
    .as("current");
}

export function daysStillToCome(days: string[], today: Date): string[] {
  return days.filter((day) => day >= toIsoDate(today));
}
