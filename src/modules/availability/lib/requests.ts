import { asc, eq } from "drizzle-orm";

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

export function daysStillToCome(days: string[], today: Date): string[] {
  return days.filter((day) => day >= toIsoDate(today));
}
