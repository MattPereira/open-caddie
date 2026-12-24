import "server-only";

import { cookies } from "next/headers";

import { startOfTodayIn, TIME_ZONE_COOKIE } from ".";

export async function getPlayerDateOf(instant: Date): Promise<Date> {
  const timeZone = (await cookies()).get(TIME_ZONE_COOKIE)?.value;
  return startOfTodayIn(timeZone, instant);
}

export async function getPlayerToday(): Promise<Date> {
  return getPlayerDateOf(new Date());
}
