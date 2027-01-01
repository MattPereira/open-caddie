import { asc, eq, gte, max } from "drizzle-orm";

import { db } from "@/db";
import { availabilityRequestDays, availabilityRequests } from "@/db/schema";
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
