import "server-only";

import { cookies } from "next/headers";

import { startOfTodayIn, TIME_ZONE_COOKIE } from ".";

export async function getPlayerToday(): Promise<Date> {
  const timeZone = (await cookies()).get(TIME_ZONE_COOKIE)?.value;
  return startOfTodayIn(timeZone, new Date());
}
