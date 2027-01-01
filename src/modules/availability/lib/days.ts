import { formatDate, parseDateOnly, toIsoDate } from "@/lib/dates";

const SATURDAY = 6;
const SUNDAY = 0;
const PREFILLED_WEEKS = 4;
const DAY_MS = 24 * 60 * 60 * 1000;

type DayWithPlayers = { day: string; canPlay: { playerId: string }[] };

export function isWeekendDay(day: string): boolean {
  return [SATURDAY, SUNDAY].includes(weekdayOf(day));
}

export function groupIntoWeekends<Day extends { day: string }>(days: Day[]) {
  const weekends = new Map<string, { saturday?: Day; sunday?: Day }>();
  for (const day of days) {
    const isSunday = weekdayOf(day.day) === SUNDAY;
    const starts = isSunday
      ? toIsoDate(new Date(parseDateOnly(day.day).getTime() - DAY_MS))
      : day.day;
    weekends.set(starts, {
      ...weekends.get(starts),
      [isSunday ? "sunday" : "saturday"]: day,
    });
  }
  return [...weekends].map(([starts, weekend]) => ({ starts, ...weekend }));
}

export function fullestDay<Day extends DayWithPlayers>(
  days: Day[],
): Day | undefined {
  return days.toSorted((a, b) => b.canPlay.length - a.canPlay.length)[0];
}

export function headcount(
  { canPlay }: DayWithPlayers,
  picking?: { playerId: string; isPicked: boolean },
): number {
  if (!picking) return canPlay.length;
  const others = canPlay.filter((p) => p.playerId !== picking.playerId).length;
  return picking.isPicked ? others + 1 : others;
}

export function upcomingWeekendDays(today: Date): string[] {
  return Array.from({ length: PREFILLED_WEEKS * 7 }, (_, index) =>
    toIsoDate(new Date(today.getTime() + (index + 1) * DAY_MS)),
  ).filter(isWeekendDay);
}

export function monthsOf(
  days: { day: string }[],
  joinedBy: "and" | "or" = "and",
): string {
  const months = new Set(days.map(({ day }) => formatDate(day, "month")));
  return new Intl.ListFormat("en-US", {
    type: joinedBy === "or" ? "disjunction" : "conjunction",
  }).format(months);
}

function weekdayOf(day: string): number {
  return parseDateOnly(day).getUTCDay();
}
